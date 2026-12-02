import * as THREE from 'three';
import './style.css';
import { TestArena } from './world/TestArena';
import { LeonisController, type PlayerInputState } from './entities/LeonisController';
import { LuxCompanion } from './entities/LuxCompanion';
import { Hud } from './ui/Hud';
import { BOSSES, WEAPONS } from './data/gameCatalog';
import { soundEffects } from './audio/soundEffects';

async function bootstrap(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;

  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  app.appendChild(renderer.domElement);

  // Scene & Camera
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    52,
    window.innerWidth / window.innerHeight,
    0.1,
    120,
  );

  // World, Player, Companion
  const arena = new TestArena();
  const leonis = new LeonisController();
  const lux = new LuxCompanion();

  let weaponIdx = 0;
  let bossIdx = 0;
  let camYaw = Math.PI;
  let camPitch = 0.28;
  let camDistance = 5.4;

  const keys = new Set<string>();

  const getMoveInput = (): PlayerInputState => {
    let moveX = 0;
    let moveZ = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ -= 1;
    const keySprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

    const touchMove = hud.getTouchMove();
    if (Math.hypot(touchMove.moveX, touchMove.moveZ) > 0.01) {
      moveX += touchMove.moveX;
      moveZ += touchMove.moveZ;
    }
    return {
      moveX,
      moveZ,
      sprint: keySprint || touchMove.sprint,
    };
  };

  const handleInteract = (): void => {
    if (hud.isDialogueOpen()) {
      hud.advanceDialogue();
      return;
    }
    const result = arena.interactNearest(leonis);
    if (result) {
      hud.showDialogue(result.speaker, result.lines);
      if (result.rewardWeapon) {
        const idx = WEAPONS.findIndex((w) => w.id === result.rewardWeapon?.id);
        if (idx >= 0) weaponIdx = idx;
      }
    }
  };

  const hud = new Hud(app, {
    onBurstClick: () => {
      soundEffects.unlock();
      leonis.toggleBurstGear();
    },
    onAttackClick: () => {
      soundEffects.unlock();
      leonis.triggerAttack();
    },
    onParryClick: () => {
      soundEffects.unlock();
      leonis.triggerParry();
    },
    onDodgeClick: () => {
      soundEffects.unlock();
      leonis.triggerDodge(getMoveInput(), camYaw);
    },
    onHealClick: () => {
      soundEffects.unlock();
      leonis.healWithPotion();
    },
    onInteractClick: () => {
      soundEffects.unlock();
      handleInteract();
    },
    onWeaponCycle: () => {
      soundEffects.unlock();
      weaponIdx = (weaponIdx + 1) % WEAPONS.length;
      void leonis.equipWeapon(WEAPONS[weaponIdx]);
    },
    onBossCycle: () => {
      soundEffects.unlock();
      bossIdx = (bossIdx + 1) % BOSSES.length;
      void arena.switchBoss(BOSSES[bossIdx]);
    },
    onRetryClick: () => {
      soundEffects.unlock();
      leonis.respawn();
    },
  });

  arena.setOnJustParry(() => {
    hud.triggerJustParryFlash();
  });

  leonis.setCallbacks({
    onAttackHit: (origin, forward, weapon, isBurst) => {
      arena.handlePlayerAttack(origin, forward, weapon, isBurst);
    },
    onParry: (origin) => {
      arena.handlePlayerParry(origin);
    },
    getNearestEnemy: (origin, maxRadius) => arena.getNearestEnemyPosition(origin, maxRadius),
  });

  await Promise.all([arena.init(scene), leonis.init(), lux.init()]);
  scene.add(leonis.root);
  scene.add(lux.root);

  // Keyboard Input
  window.addEventListener('keydown', (e) => {
    soundEffects.unlock();
    keys.add(e.code);
    if (e.code === 'KeyJ') {
      leonis.triggerAttack();
    } else if (e.code === 'KeyK') {
      leonis.triggerParry();
    } else if (e.code === 'KeyL' || e.code === 'Space') {
      e.preventDefault();
      leonis.triggerDodge(getMoveInput(), camYaw);
    } else if (e.code === 'KeyE') {
      leonis.toggleBurstGear();
    } else if (e.code === 'KeyR') {
      leonis.healWithPotion();
    } else if (e.code === 'KeyF') {
      handleInteract();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  // Third-person camera orbit, pinch-to-zoom & combat input
  interface PointerTrack {
    x: number;
    y: number;
    moved: boolean;
  }

  const activePointers = new Map<number, PointerTrack>();
  let lastPinchDist: number | null = null;
  const canvas = renderer.domElement;

  const getPinchDistance = (): number | null => {
    if (activePointers.size !== 2) return null;
    const pts = Array.from(activePointers.values());
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener(
    'touchstart',
    (e) => {
      soundEffects.unlock();
      e.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener('pointerdown', (e) => {
    soundEffects.unlock();
    if (e.pointerType === 'mouse' && e.button === 2) {
      leonis.triggerParry();
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) {
      return;
    }

    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      moved: false,
    });

    if (activePointers.size === 2) {
      lastPinchDist = getPinchDistance();
      for (const track of activePointers.values()) {
        track.moved = true;
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const track = activePointers.get(e.pointerId);
    if (!track) return;

    const dx = e.clientX - track.x;
    const dy = e.clientY - track.y;
    if (Math.hypot(dx, dy) > 4) {
      track.moved = true;
    }
    track.x = e.clientX;
    track.y = e.clientY;

    if (activePointers.size === 1) {
      camYaw -= dx * 0.0055;
      camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0045, -0.15, 1.05);
    } else if (activePointers.size === 2) {
      const currDist = getPinchDistance();
      if (currDist !== null && lastPinchDist !== null) {
        const delta = lastPinchDist - currDist;
        camDistance = THREE.MathUtils.clamp(camDistance + delta * 0.015, 3.0, 9.5);
      }
      lastPinchDist = currDist;
    }
  });

  const handlePointerEnd = (e: PointerEvent): void => {
    const track = activePointers.get(e.pointerId);
    if (!track) return;

    if (activePointers.size === 1 && !track.moved && (e.pointerType === 'mouse' || !hud.isTouchMode())) {
      leonis.triggerAttack();
    }

    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) {
      lastPinchDist = null;
    }
  };

  canvas.addEventListener('pointerup', handlePointerEnd);
  canvas.addEventListener('pointercancel', handlePointerEnd);

  canvas.addEventListener(
    'wheel',
    (e) => {
      camDistance = THREE.MathUtils.clamp(camDistance + e.deltaY * 0.003, 3.0, 9.5);
    },
    { passive: true },
  );

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Main Loop
  const clock = new THREE.Clock();
  const camTarget = new THREE.Vector3();
  const desiredCamPos = new THREE.Vector3();

  const animate = (): void => {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);

    const input = getMoveInput();
    leonis.update(dt, input, camYaw);
    lux.update(dt, leonis);
    arena.update(dt, leonis);

    hud.update({
      hp: leonis.getHp(),
      maxHp: leonis.getMaxHp(),
      potions: leonis.getPotions(),
      burstGauge: leonis.getBurstGauge(),
      isBurstActive: leonis.isBurstActive(),
      dodgeCooldownRatio: leonis.getDodgeCooldownRatio(),
      isDead: leonis.isDead(),
      weaponName: leonis.getCurrentWeapon().name,
      bossStatus: arena.getBossStatus(),
      interactHint: arena.getNearestInteractable(leonis.root.position),
    });

    // Smooth camera follow
    camTarget.copy(leonis.root.position).add(new THREE.Vector3(0, 1.32, 0));
    const horizDist = Math.cos(camPitch) * camDistance;
    const vertDist = Math.sin(camPitch) * camDistance;

    desiredCamPos.set(
      camTarget.x + Math.sin(camYaw) * horizDist,
      Math.max(0.45, camTarget.y + vertDist),
      camTarget.z + Math.cos(camYaw) * horizDist,
    );

    camera.position.lerp(desiredCamPos, 1 - Math.exp(-12 * dt));
    camera.lookAt(camTarget);

    renderer.render(scene, camera);
  };

  animate();
}

void bootstrap();
