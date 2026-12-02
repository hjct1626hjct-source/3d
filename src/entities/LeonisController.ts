import * as THREE from 'three';
import { modelLoader } from '../assets/modelLoader';
import { createSwordFallback } from '../assets/fallbacks';
import { WEAPONS, type WeaponDef } from '../data/gameCatalog';
import { soundEffects } from '../audio/soundEffects';

export type LocomotionState = 'Idle' | 'Walk' | 'Run';
export type ActionState = 'SwordSlash' | 'Parry' | 'Dodge';
export type LeonisAnimState = LocomotionState | ActionState;

export interface PlayerInputState {
  moveX: number;
  moveZ: number;
  sprint: boolean;
}

interface ModelRig {
  scene: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<LeonisAnimState, THREE.AnimationAction>;
  weaponSocket: THREE.Group;
  weaponSocketL: THREE.Group;
}

const CROSSFADE_DURATION = 0.15;
const WALK_SPEED = 3.0;
const RUN_SPEED = 6.4;
const DODGE_SPEED = 13.5;
const DODGE_DURATION = 0.28;
const DODGE_INVULN = 0.3;
const DODGE_COOLDOWN = 2.0;
const PARRY_WINDOW = 0.42;
const AUTO_FACE_RADIUS = 6.0;
const ARENA_RADIUS = 21.5;

export class LeonisController {
  public readonly root = new THREE.Group();

  private normalRig: ModelRig | null = null;
  private burstRig: ModelRig | null = null;
  private activeRig: ModelRig | null = null;

  private weaponMesh: THREE.Object3D | null = null;
  private leftWeaponMesh: THREE.Object3D | null = null;
  private weaponHiltSocket: THREE.Object3D | null = null;
  private weaponBurstMaterials: THREE.MeshStandardMaterial[] = [];
  private currentWeapon: WeaponDef = WEAPONS[0];

  private currentState: LeonisAnimState = 'Idle';
  private isActionLocked = false;
  private currentSpeed = 0;
  private desiredMoveDir = new THREE.Vector3();

  // Combat stats & timers
  private readonly maxHp = 1000;
  private hp = 1000;
  private potions = 3;
  private dead = false;

  private burstActive = false;
  private burstGauge = 100;

  private dodgeTimer = 0;
  private dodgeInvulnTimer = 0;
  private dodgeCooldownTimer = 0;
  private dodgeDir = new THREE.Vector3(0, 0, 1);

  private parryWindowTimer = 0;
  private attackHitTriggered = false;

  private burstAuraRing: THREE.Mesh;

  private onAttackHitCallback?: (
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    weapon: WeaponDef,
    isBurst: boolean,
  ) => void;
  private onParryCallback?: (origin: THREE.Vector3) => void;
  private getNearestEnemyCallback?: (origin: THREE.Vector3, maxRadius: number) => THREE.Vector3 | null;

  constructor() {
    this.root.name = 'LeonisPlayerRoot';

    // Subtle cyan aura ring under feet during Burst Gear
    const auraGeo = new THREE.RingGeometry(0.45, 0.72, 32);
    auraGeo.rotateX(-Math.PI / 2);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.burstAuraRing = new THREE.Mesh(auraGeo, auraMat);
    this.burstAuraRing.position.y = 0.04;
    this.root.add(this.burstAuraRing);
  }

  public setCallbacks(callbacks: {
    onAttackHit?: (
      origin: THREE.Vector3,
      forward: THREE.Vector3,
      weapon: WeaponDef,
      isBurst: boolean,
    ) => void;
    onParry?: (origin: THREE.Vector3) => void;
    getNearestEnemy?: (origin: THREE.Vector3, maxRadius: number) => THREE.Vector3 | null;
  }): void {
    this.onAttackHitCallback = callbacks.onAttackHit;
    this.onParryCallback = callbacks.onParry;
    this.getNearestEnemyCallback = callbacks.getNearestEnemy;
  }

  public async init(): Promise<void> {
    const [normalLoaded, burstLoaded] = await Promise.all([
      modelLoader.load('leonis_weather_rigged.glb', () => this.createHumanoidFallback(0x3b82f6)),
      modelLoader.load('leonis_burst_rigged.glb', () => this.createHumanoidFallback(0x0ea5e9)),
    ]);

    this.normalRig = this.buildRig(normalLoaded.scene, normalLoaded.animations);
    this.burstRig = this.buildRig(burstLoaded.scene, burstLoaded.animations);

    this.burstRig.scene.visible = false;
    this.root.add(this.normalRig.scene);
    this.root.add(this.burstRig.scene);

    this.activeRig = this.normalRig;
    const idleAction = this.activeRig.actions.get('Idle');
    if (idleAction) {
      idleAction.play();
      this.currentState = 'Idle';
    }

    await this.equipWeapon(this.currentWeapon);
  }

  private createHumanoidFallback(color: number): THREE.Object3D {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 1.15, 4, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5 }),
    );
    body.position.y = 0.875;
    g.add(body);
    return g;
  }

  private buildRig(scene: THREE.Object3D, animations: THREE.AnimationClip[]): ModelRig {
    const mixer = new THREE.AnimationMixer(scene);
    const actions = new Map<LeonisAnimState, THREE.AnimationAction>();

    const findClip = (names: string[]): THREE.AnimationClip | null => {
      for (const n of names) {
        const c = THREE.AnimationClip.findByName(animations, n);
        if (c) return c;
      }
      return null;
    };

    const idleClip = findClip(['Idle']);
    const walkClip = findClip(['Walk', 'Idle']);
    const runClip = findClip(['Run', 'Walk', 'Idle']);
    const slashClip = findClip(['SwordSlash', 'Attack']);
    const parryClip = findClip(['Parry', 'Attack', 'Idle']);

    const register = (state: LeonisAnimState, clip: THREE.AnimationClip | null, once: boolean, speed = 1): void => {
      if (!clip) return;
      const action = mixer.clipAction(clip);
      if (once) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      action.timeScale = speed;
      actions.set(state, action);
    };

    register('Idle', idleClip, false, 1);
    register('Walk', walkClip, false, 1);
    register('Run', runClip, false, runClip?.name === 'Walk' ? 1.45 : 1);
    register('SwordSlash', slashClip, true, 1.15);
    register('Parry', parryClip, true, parryClip?.name === 'Parry' ? 1 : 1.4);

    mixer.addEventListener('finished', (event) => {
      if (this.activeRig?.mixer !== mixer) return;
      const finishedAction = event.action as THREE.AnimationAction;
      const slashAction = actions.get('SwordSlash');
      const parryAction = actions.get('Parry');

      if (finishedAction === slashAction || finishedAction === parryAction) {
        if (this.currentState === 'SwordSlash' || this.currentState === 'Parry') {
          this.isActionLocked = false;
          const nextLocomotion = this.resolveLocomotionState();
          this.transitionTo(nextLocomotion, CROSSFADE_DURATION);
        }
      }
    });

    const handR = scene.getObjectByName('Hand_R');
    const socketParent = handR ?? scene;
    const weaponSocket = new THREE.Group();
    weaponSocket.name = 'WeaponSocket_R';
    if (handR) {
      weaponSocket.position.set(0, 0.04, 0.02);
      weaponSocket.rotation.set(Math.PI * 0.5, 0, 0);
    } else {
      weaponSocket.position.set(0.38, 1.0, 0.2);
    }
    socketParent.add(weaponSocket);

    const handL = scene.getObjectByName('Hand_L');
    const socketParentL = handL ?? scene;
    const weaponSocketL = new THREE.Group();
    weaponSocketL.name = 'WeaponSocket_L';
    if (handL) {
      weaponSocketL.position.set(0, 0.04, 0.02);
      weaponSocketL.rotation.set(Math.PI * 0.5, 0, 0);
    } else {
      weaponSocketL.position.set(-0.38, 1.0, 0.2);
    }
    socketParentL.add(weaponSocketL);

    return { scene, mixer, actions, weaponSocket, weaponSocketL };
  }

  public async equipWeapon(weapon: WeaponDef): Promise<void> {
    this.currentWeapon = weapon;
    const loaded = await modelLoader.load(weapon.fileName, createSwordFallback);

    if (this.weaponMesh && this.weaponMesh.parent) {
      this.weaponMesh.parent.remove(this.weaponMesh);
    }
    if (this.leftWeaponMesh && this.leftWeaponMesh.parent) {
      this.leftWeaponMesh.parent.remove(this.leftWeaponMesh);
      this.leftWeaponMesh = null;
    }

    this.weaponMesh = loaded.scene;
    this.weaponBurstMaterials = [];

    let hilt = this.weaponMesh.getObjectByName('WeaponHiltSocket');
    if (!hilt) {
      hilt = new THREE.Group();
      hilt.name = 'WeaponHiltSocket';
      hilt.position.set(0, 0.02, 0.05);
      this.weaponMesh.add(hilt);
    }
    this.weaponHiltSocket = hilt;

    this.weaponMesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        if (obj.material.userData.isBurstEmissive) {
          this.weaponBurstMaterials.push(obj.material);
        }
      }
    });

    if (this.activeRig) {
      this.activeRig.weaponSocket.add(this.weaponMesh);
    }

    // Equip second dagger in Hand_L for twin_daggers
    if (weapon.id === 'twin_daggers') {
      const leftLoaded = await modelLoader.load(weapon.fileName, createSwordFallback);
      this.leftWeaponMesh = leftLoaded.scene;
      this.leftWeaponMesh.scale.x = -1;
      if (this.activeRig) {
        this.activeRig.weaponSocketL.add(this.leftWeaponMesh);
      }
    }
  }

  public getCurrentWeapon(): WeaponDef {
    return this.currentWeapon;
  }

  private faceNearestEnemy(): void {
    if (!this.getNearestEnemyCallback) return;
    const targetPos = this.getNearestEnemyCallback(this.root.position, AUTO_FACE_RADIUS);
    if (!targetPos) return;

    const dx = targetPos.x - this.root.position.x;
    const dz = targetPos.z - this.root.position.z;
    if (dx * dx + dz * dz < 0.0001) return;

    const yaw = Math.atan2(dx, dz);
    this.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  }

  public triggerAttack(): boolean {
    if (this.dead) return false;
    // Allow attack only when not locked by Parry/Dodge/another SwordSlash
    if (this.isActionLocked) return false;
    if (!this.activeRig?.actions.get('SwordSlash')) return false;

    this.faceNearestEnemy();
    this.isActionLocked = true;
    this.attackHitTriggered = false;
    this.transitionTo('SwordSlash', 0.07);
    soundEffects.playSlash(this.burstActive);
    return true;
  }

  public triggerParry(): boolean {
    if (this.dead) return false;
    // Attack-cancel support: SwordSlash can be immediately canceled into Parry!
    if (this.isActionLocked && this.currentState !== 'SwordSlash') return false;
    if (!this.activeRig?.actions.get('Parry')) return false;

    this.faceNearestEnemy();
    this.isActionLocked = true;
    this.attackHitTriggered = true;
    this.parryWindowTimer = PARRY_WINDOW;
    this.transitionTo('Parry', 0.06);
    soundEffects.playParry();

    if (this.onParryCallback) {
      const origin = this.root.position.clone().add(new THREE.Vector3(0, 1.05, 0));
      this.onParryCallback(origin);
    }
    return true;
  }

  public triggerDodge(input?: PlayerInputState, cameraYaw = 0): boolean {
    if (this.dead) return false;
    if (this.dodgeCooldownTimer > 0) return false;
    // Attack-cancel support: SwordSlash (or Parry) can be canceled into Dodge!
    if (this.isActionLocked && this.currentState === 'Dodge') return false;

    this.isActionLocked = true;
    this.attackHitTriggered = true;
    this.parryWindowTimer = 0;
    this.dodgeTimer = DODGE_DURATION;
    this.dodgeInvulnTimer = DODGE_INVULN;
    this.dodgeCooldownTimer = DODGE_COOLDOWN;

    if (input && Math.hypot(input.moveX, input.moveZ) > 0.05) {
      const len = Math.hypot(input.moveX, input.moveZ);
      const nx = input.moveX / len;
      const nz = input.moveZ / len;
      const sinYaw = Math.sin(cameraYaw);
      const cosYaw = Math.cos(cameraYaw);
      this.dodgeDir.set(nx * cosYaw + nz * -sinYaw, 0, nx * -sinYaw + nz * -cosYaw).normalize();
      const yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
      this.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    } else {
      this.getForwardDirection(this.dodgeDir);
    }

    this.transitionTo('Run', 0.05);
    this.currentState = 'Dodge';
    soundEffects.playDodge();
    return true;
  }

  public toggleBurstGear(): boolean {
    if (this.dead) return false;

    if (this.burstActive) {
      this.setBurstModelActive(false);
      return false;
    }

    if (this.burstGauge < 20) return false;
    this.setBurstModelActive(true);
    soundEffects.playBurst();
    return true;
  }

  private setBurstModelActive(active: boolean): void {
    this.burstActive = active;
    // Reset action locks & timers so toggling Burst mid-action never soft-locks controls
    this.isActionLocked = false;
    this.dodgeTimer = 0;
    this.parryWindowTimer = 0;
    this.attackHitTriggered = true;

    if (!this.normalRig || !this.burstRig) return;

    const nextRig = active ? this.burstRig : this.normalRig;
    const prevRig = this.activeRig;
    if (prevRig === nextRig) return;

    if (prevRig) {
      prevRig.scene.visible = false;
      prevRig.mixer.stopAllAction();
    }

    nextRig.scene.visible = true;
    this.activeRig = nextRig;

    if (this.weaponMesh) {
      nextRig.weaponSocket.add(this.weaponMesh);
    }
    if (this.leftWeaponMesh) {
      nextRig.weaponSocketL.add(this.leftWeaponMesh);
    }

    const locomotion = this.resolveLocomotionState();
    this.currentState = locomotion;
    const action = nextRig.actions.get(locomotion) ?? nextRig.actions.get('Idle');
    if (action) {
      action.reset().setEffectiveWeight(1).play();
    }
  }

  public onJustParrySuccess(): void {
    this.isActionLocked = false;
    this.parryWindowTimer = 0;
  }

  public healWithPotion(): boolean {
    if (this.dead || this.potions <= 0 || this.hp >= this.maxHp) return false;
    this.potions -= 1;
    this.hp = Math.min(this.maxHp, this.hp + 380);
    soundEffects.playHeal();
    return true;
  }

  public addPotions(count: number): void {
    this.potions += count;
  }

  public takeDamage(amount: number): boolean {
    if (this.dead || this.dodgeInvulnTimer > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    soundEffects.playPlayerHit();
    if (this.hp <= 0) {
      this.handleDeath();
    }
    return true;
  }

  private handleDeath(): void {
    this.hp = 0;
    this.dead = true;
    this.isActionLocked = false;
    this.setBurstModelActive(false);
  }

  public respawn(): void {
    this.hp = this.maxHp;
    this.dead = false;
    this.potions = Math.max(this.potions, 3);
    this.burstGauge = 100;
    this.dodgeCooldownTimer = 0;
    this.dodgeInvulnTimer = 0;
    this.dodgeTimer = 0;
    this.parryWindowTimer = 0;
    this.isActionLocked = false;
    this.setBurstModelActive(false);
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.transitionTo('Idle', 0.1);
  }

  public isParryingNow(): boolean {
    return this.parryWindowTimer > 0;
  }

  public isInvulnerable(): boolean {
    return this.dodgeInvulnTimer > 0;
  }

  public isDead(): boolean {
    return this.dead;
  }

  public getHp(): number {
    return this.hp;
  }

  public getMaxHp(): number {
    return this.maxHp;
  }

  public getPotions(): number {
    return this.potions;
  }

  public getDodgeCooldownRatio(): number {
    return this.dodgeCooldownTimer / DODGE_COOLDOWN;
  }

  public isBurstActive(): boolean {
    return this.burstActive;
  }

  public getBurstGauge(): number {
    return this.burstGauge;
  }

  public getWeaponHiltWorldPosition(target: THREE.Vector3): boolean {
    if (!this.weaponHiltSocket) return false;
    this.weaponHiltSocket.getWorldPosition(target);
    return true;
  }

  public getWeaponHiltWorldQuaternion(target: THREE.Quaternion): boolean {
    if (!this.weaponHiltSocket) return false;
    this.weaponHiltSocket.getWorldQuaternion(target);
    return true;
  }

  public getForwardDirection(target: THREE.Vector3): THREE.Vector3 {
    target.set(0, 0, 1).applyQuaternion(this.root.quaternion).normalize();
    return target;
  }

  private resolveLocomotionState(): LocomotionState {
    if (this.currentSpeed > 4.2) return 'Run';
    if (this.currentSpeed > 0.25) return 'Walk';
    return 'Idle';
  }

  private transitionTo(nextState: LeonisAnimState, fadeDuration: number): void {
    if (!this.activeRig) return;
    if (
      this.currentState === nextState &&
      nextState !== 'SwordSlash' &&
      nextState !== 'Parry' &&
      nextState !== 'Dodge'
    ) {
      return;
    }

    const animKey: LeonisAnimState = nextState === 'Dodge' ? 'Run' : nextState;
    const prevKey: LeonisAnimState = this.currentState === 'Dodge' ? 'Run' : this.currentState;
    const prevAction = this.activeRig.actions.get(prevKey);
    const nextAction = this.activeRig.actions.get(animKey);
    if (!nextAction) return;

    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(fadeDuration);
    }

    nextAction.reset();
    nextAction.setEffectiveWeight(1);
    nextAction.fadeIn(fadeDuration);
    nextAction.play();

    this.currentState = nextState;
  }

  public update(dt: number, input: PlayerInputState, cameraYaw: number): void {
    if (this.dead) {
      if (this.activeRig) {
        this.activeRig.mixer.update(dt * 0.2);
      }
      return;
    }

    // Cooldowns & timers
    if (this.dodgeCooldownTimer > 0) {
      this.dodgeCooldownTimer = Math.max(0, this.dodgeCooldownTimer - dt);
    }
    if (this.dodgeInvulnTimer > 0) {
      this.dodgeInvulnTimer = Math.max(0, this.dodgeInvulnTimer - dt);
    }
    if (this.parryWindowTimer > 0) {
      this.parryWindowTimer = Math.max(0, this.parryWindowTimer - dt);
    }

    // Burst Gear (v5.0): drains 3% Max HP per second; never auto-cancels at HP 1, dies at HP 0
    if (this.burstActive) {
      this.hp = Math.max(0, this.hp - this.maxHp * 0.03 * dt);
      if (this.hp <= 0) {
        this.handleDeath();
        return;
      }
    } else {
      this.burstGauge = Math.min(100, this.burstGauge + dt * 10);
    }

    // Aura ring & weapon emissive
    const auraMat = this.burstAuraRing.material as THREE.MeshBasicMaterial;
    auraMat.opacity = THREE.MathUtils.lerp(
      auraMat.opacity,
      this.burstActive ? 0.65 : 0,
      1 - Math.exp(-10 * dt),
    );
    this.burstAuraRing.rotation.z += dt * 2.5;

    const targetEmissive = this.burstActive ? 3.2 : 0.9;
    for (const mat of this.weaponBurstMaterials) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(
        mat.emissiveIntensity,
        targetEmissive,
        1 - Math.exp(-10 * dt),
      );
    }

    // Dodge dash movement
    if (this.currentState === 'Dodge') {
      this.dodgeTimer -= dt;
      this.root.position.addScaledVector(this.dodgeDir, DODGE_SPEED * dt);
      this.clampToArena();
      if (this.dodgeTimer <= 0) {
        this.isActionLocked = false;
        this.transitionTo(this.resolveLocomotionState(), 0.12);
      }
      this.activeRig?.mixer.update(dt * 1.4);
      return;
    }

    // Camera-relative movement
    const inputLen = Math.hypot(input.moveX, input.moveZ);
    if (inputLen > 0.01 && !this.isActionLocked) {
      const nx = input.moveX / Math.max(1, inputLen);
      const nz = input.moveZ / Math.max(1, inputLen);

      const sinYaw = Math.sin(cameraYaw);
      const cosYaw = Math.cos(cameraYaw);

      this.desiredMoveDir
        .set(nx * cosYaw + nz * -sinYaw, 0, nx * -sinYaw + nz * -cosYaw)
        .normalize();

      const targetSpeed = input.sprint ? RUN_SPEED : WALK_SPEED;
      this.currentSpeed = THREE.MathUtils.lerp(
        this.currentSpeed,
        targetSpeed,
        1 - Math.exp(-14 * dt),
      );

      const targetYaw = Math.atan2(this.desiredMoveDir.x, this.desiredMoveDir.z);
      const currentQuat = this.root.quaternion.clone();
      const targetQuat = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        targetYaw,
      );
      currentQuat.slerp(targetQuat, 1 - Math.exp(-14 * dt));
      this.root.quaternion.copy(currentQuat);
    } else {
      const damping = this.isActionLocked ? 18 : 14;
      this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, 0, 1 - Math.exp(-damping * dt));
    }

    if (this.currentSpeed > 0.01) {
      this.root.position.addScaledVector(this.desiredMoveDir, this.currentSpeed * dt);
      this.clampToArena();
    }

    // Hit detection mid-way through SwordSlash
    if (this.currentState === 'SwordSlash' && !this.attackHitTriggered && this.activeRig) {
      const slashAction = this.activeRig.actions.get('SwordSlash');
      if (slashAction) {
        const clipDuration = slashAction.getClip().duration;
        if (slashAction.time >= clipDuration * 0.32) {
          this.attackHitTriggered = true;
          if (this.onAttackHitCallback) {
            const origin = this.root.position.clone().add(new THREE.Vector3(0, 1.0, 0));
            const forward = this.getForwardDirection(new THREE.Vector3());
            this.onAttackHitCallback(origin, forward, this.currentWeapon, this.burstActive);
          }
        }
      }
    }

    if (!this.isActionLocked) {
      const nextLocomotion = this.resolveLocomotionState();
      if (nextLocomotion !== this.currentState) {
        this.transitionTo(nextLocomotion, CROSSFADE_DURATION);
      }
    }

    if (this.activeRig) {
      this.activeRig.mixer.update(dt);
    }
  }

  private clampToArena(): void {
    const dist = Math.hypot(this.root.position.x, this.root.position.z);
    if (dist > ARENA_RADIUS) {
      const scale = ARENA_RADIUS / dist;
      this.root.position.x *= scale;
      this.root.position.z *= scale;
    }
  }
}
