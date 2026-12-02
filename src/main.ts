import * as THREE from 'three';
import './style.css';
import { TestArena } from './world/TestArena';
import { LeonisController } from './entities/LeonisController';
import { LuxCompanion } from './entities/LuxCompanion';
import { Hud } from './ui/Hud';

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

  // World, Player, Companion & HUD
  const arena = new TestArena();
  const leonis = new LeonisController();
  const lux = new LuxCompanion();
  const hud = new Hud(app, () => {
    leonis.toggleBurstGear();
  });

  leonis.setCallbacks({
    onAttackHit: (origin, forward) => {
      arena.handlePlayerAttack(origin, forward, leonis.isBurstActive());
    },
    onParry: (origin) => {
      arena.handlePlayerParry(origin);
    },
  });

  await Promise.all([arena.init(scene), leonis.init(), lux.init()]);
  scene.add(leonis.root);
  scene.add(lux.root);

  // Input State
  const keys = new Set<string>();
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'KeyJ') {
      leonis.triggerAttack();
    } else if (e.code === 'KeyK' || e.code === 'KeyF') {
      leonis.triggerParry();
    } else if (e.code === 'KeyE') {
      leonis.toggleBurstGear();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  // Third-person camera orbit & mouse combat input
  let camYaw = Math.PI; // Start behind Leonis facing the sentinel
  let camPitch = 0.28;
  let camDistance = 5.2;

  let isPointerDown = false;
  let pointerMoved = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  const canvas = renderer.domElement;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0) {
      isPointerDown = true;
      pointerMoved = false;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    } else if (e.button === 2) {
      leonis.triggerParry();
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!isPointerDown) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    if (Math.hypot(dx, dy) > 3) {
      pointerMoved = true;
    }
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    camYaw -= dx * 0.0055;
    camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0045, -0.15, 1.05);
  });

  window.addEventListener('pointerup', (e) => {
    if (e.button === 0 && isPointerDown) {
      if (!pointerMoved) {
        leonis.triggerAttack();
      }
      isPointerDown = false;
    }
  });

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

    // Gather movement input
    let moveX = 0;
    let moveZ = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ -= 1;
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

    leonis.update(dt, { moveX, moveZ, sprint }, camYaw);
    lux.update(dt, leonis);
    arena.update(dt);
    hud.update(leonis.getBurstGauge(), leonis.isBurstActive());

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
