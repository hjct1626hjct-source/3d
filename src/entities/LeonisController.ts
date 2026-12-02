import * as THREE from 'three';
import { modelLoader } from '../assets/modelLoader';
import { createSwordFallback } from '../assets/fallbacks';

export type LocomotionState = 'Idle' | 'Walk' | 'Run';
export type ActionState = 'SwordSlash' | 'Parry';
export type LeonisAnimState = LocomotionState | ActionState;

export interface PlayerInputState {
  moveX: number; // -1..1 (camera-relative right)
  moveZ: number; // -1..1 (camera-relative forward)
  sprint: boolean;
}

const CROSSFADE_DURATION = 0.15;
const WALK_SPEED = 2.8;
const RUN_SPEED = 6.2;
const ARENA_RADIUS = 21.5;

export class LeonisController {
  public readonly root = new THREE.Group();
  private model: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<LeonisAnimState, THREE.AnimationAction>();

  private currentState: LeonisAnimState = 'Idle';
  private isActionLocked = false;
  private currentSpeed = 0;
  private desiredMoveDir = new THREE.Vector3();

  private weaponSocket: THREE.Group | null = null;
  private weaponHiltSocket: THREE.Object3D | null = null;
  private weaponBurstMaterials: THREE.MeshStandardMaterial[] = [];

  private burstActive = false;
  private burstTimer = 0;
  private readonly burstDuration = 10.0;
  private burstGauge = 100;

  private onAttackHitCallback?: (origin: THREE.Vector3, forward: THREE.Vector3) => void;
  private onParryCallback?: (origin: THREE.Vector3) => void;
  private attackHitTriggered = false;

  constructor() {
    this.root.name = 'LeonisPlayerRoot';
  }

  public setCallbacks(callbacks: {
    onAttackHit?: (origin: THREE.Vector3, forward: THREE.Vector3) => void;
    onParry?: (origin: THREE.Vector3) => void;
  }): void {
    this.onAttackHitCallback = callbacks.onAttackHit;
    this.onParryCallback = callbacks.onParry;
  }

  public async init(): Promise<void> {
    const loaded = await modelLoader.load('leonis_weather_rigged.glb', () => {
      // Fallback humanoid capsule if GLB is somehow missing
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.28, 1.15, 4, 12),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.5 }),
      );
      body.position.y = 0.875;
      g.add(body);
      return g;
    });

    this.model = loaded.scene;
    this.root.add(this.model);

    // Setup AnimationMixer & map built-in clips
    this.mixer = new THREE.AnimationMixer(this.model);
    const clipNames: LeonisAnimState[] = ['Idle', 'Walk', 'Run', 'SwordSlash', 'Parry'];

    for (const name of clipNames) {
      const clip = THREE.AnimationClip.findByName(loaded.animations, name);
      if (clip) {
        const action = this.mixer.clipAction(clip);
        if (name === 'SwordSlash' || name === 'Parry') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        this.actions.set(name, action);
      }
    }

    this.mixer.addEventListener('finished', (event) => {
      const finishedAction = event.action as THREE.AnimationAction;
      const slashAction = this.actions.get('SwordSlash');
      const parryAction = this.actions.get('Parry');

      if (finishedAction === slashAction || finishedAction === parryAction) {
        this.isActionLocked = false;
        const nextLocomotion = this.resolveLocomotionState();
        this.transitionTo(nextLocomotion, CROSSFADE_DURATION);
      }
    });

    // Start in Idle
    const idleAction = this.actions.get('Idle');
    if (idleAction) {
      idleAction.play();
      this.currentState = 'Idle';
    }

    // Find Hand_R bone and create WeaponSocket
    await this.attachWeaponToHandR();
  }

  private async attachWeaponToHandR(): Promise<void> {
    if (!this.model) return;

    const handR = this.model.getObjectByName('Hand_R');
    const socketParent = handR ?? this.model;

    this.weaponSocket = new THREE.Group();
    this.weaponSocket.name = 'WeaponSocket_R';

    if (handR) {
      // Align sword forward/outward from right hand bone
      this.weaponSocket.position.set(0, 0.04, 0.02);
      this.weaponSocket.rotation.set(Math.PI * 0.5, 0, 0);
    } else {
      this.weaponSocket.position.set(0.38, 1.0, 0.2);
    }

    socketParent.add(this.weaponSocket);

    const weaponLoaded = await modelLoader.load('sword.glb', createSwordFallback);
    const weaponMesh = weaponLoaded.scene;
    this.weaponSocket.add(weaponMesh);

    // Find or create hilt socket for Lux Burst Gear docking
    let hilt = weaponMesh.getObjectByName('WeaponHiltSocket');
    if (!hilt) {
      hilt = new THREE.Group();
      hilt.name = 'WeaponHiltSocket';
      hilt.position.set(0, 0.12, 0.06);
      weaponMesh.add(hilt);
    }
    this.weaponHiltSocket = hilt;

    weaponMesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        if (obj.material.userData.isBurstEmissive) {
          this.weaponBurstMaterials.push(obj.material);
        }
      }
    });
  }

  public triggerAttack(): boolean {
    if (this.isActionLocked) return false;
    const slashAction = this.actions.get('SwordSlash');
    if (!slashAction) return false;

    this.isActionLocked = true;
    this.attackHitTriggered = false;
    this.transitionTo('SwordSlash', 0.08);
    return true;
  }

  public triggerParry(): boolean {
    if (this.isActionLocked) return false;
    const parryAction = this.actions.get('Parry');
    if (!parryAction) return false;

    this.isActionLocked = true;
    this.transitionTo('Parry', 0.08);

    if (this.onParryCallback) {
      const origin = new THREE.Vector3();
      this.root.getWorldPosition(origin);
      origin.y += 1.05;
      this.onParryCallback(origin);
    }
    return true;
  }

  public toggleBurstGear(): boolean {
    if (this.burstActive) {
      this.burstActive = false;
      this.burstTimer = 0;
      return false;
    }
    if (this.burstGauge < 20) return false;

    this.burstActive = true;
    this.burstTimer = this.burstDuration;
    return true;
  }

  public isBurstActive(): boolean {
    return this.burstActive;
  }

  public getBurstGauge(): number {
    return this.burstGauge;
  }

  public getCurrentState(): LeonisAnimState {
    return this.currentState;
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
    if (this.currentState === nextState && nextState !== 'SwordSlash' && nextState !== 'Parry') {
      return;
    }

    const prevAction = this.actions.get(this.currentState);
    const nextAction = this.actions.get(nextState);
    if (!nextAction) return;

    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(fadeDuration);
    }

    nextAction.reset();
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);
    nextAction.fadeIn(fadeDuration);
    nextAction.play();

    this.currentState = nextState;
  }

  public update(dt: number, input: PlayerInputState, cameraYaw: number): void {
    // Update Burst Gear timer & gauge
    if (this.burstActive) {
      this.burstTimer -= dt;
      this.burstGauge = Math.max(0, (this.burstTimer / this.burstDuration) * 100);
      if (this.burstTimer <= 0) {
        this.burstActive = false;
        this.burstTimer = 0;
      }
    } else {
      this.burstGauge = Math.min(100, this.burstGauge + dt * 12);
    }

    // Update weapon Burst emissive intensity
    const targetEmissive = this.burstActive ? 3.2 : 0.9;
    for (const mat of this.weaponBurstMaterials) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(
        mat.emissiveIntensity,
        targetEmissive,
        1 - Math.exp(-10 * dt),
      );
    }

    // Compute camera-relative movement vector
    const inputLen = Math.hypot(input.moveX, input.moveZ);
    if (inputLen > 0.01 && !this.isActionLocked) {
      const nx = input.moveX / Math.max(1, inputLen);
      const nz = input.moveZ / Math.max(1, inputLen);

      const sinYaw = Math.sin(cameraYaw);
      const cosYaw = Math.cos(cameraYaw);

      // Forward is (-sinYaw, 0, -cosYaw), Right is (cosYaw, 0, -sinYaw)
      this.desiredMoveDir.set(
        nx * cosYaw + nz * -sinYaw,
        0,
        nx * -sinYaw + nz * -cosYaw,
      ).normalize();

      const targetSpeed = input.sprint ? RUN_SPEED : WALK_SPEED;
      this.currentSpeed = THREE.MathUtils.lerp(
        this.currentSpeed,
        targetSpeed,
        1 - Math.exp(-14 * dt),
      );

      // Rotate character smoothly toward movement direction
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
      this.currentSpeed = THREE.MathUtils.lerp(
        this.currentSpeed,
        0,
        1 - Math.exp(-damping * dt),
      );
    }

    // Apply horizontal translation within arena bounds
    if (this.currentSpeed > 0.01) {
      this.root.position.addScaledVector(this.desiredMoveDir, this.currentSpeed * dt);
      const dist = Math.hypot(this.root.position.x, this.root.position.z);
      if (dist > ARENA_RADIUS) {
        const scale = ARENA_RADIUS / dist;
        this.root.position.x *= scale;
        this.root.position.z *= scale;
      }
    }

    // Trigger hit detection mid-way through SwordSlash
    if (this.currentState === 'SwordSlash' && !this.attackHitTriggered) {
      const slashAction = this.actions.get('SwordSlash');
      if (slashAction) {
        const clipDuration = slashAction.getClip().duration;
        if (slashAction.time >= clipDuration * 0.35) {
          this.attackHitTriggered = true;
          if (this.onAttackHitCallback) {
            const origin = this.root.position.clone().add(new THREE.Vector3(0, 1.0, 0));
            const forward = this.getForwardDirection(new THREE.Vector3());
            this.onAttackHitCallback(origin, forward);
          }
        }
      }
    }

    // Locomotion crossfade (Idle <-> Walk <-> Run) when not locked by action
    if (!this.isActionLocked) {
      const nextLocomotion = this.resolveLocomotionState();
      if (nextLocomotion !== this.currentState) {
        this.transitionTo(nextLocomotion, CROSSFADE_DURATION);
      }
    }

    if (this.mixer) {
      this.mixer.update(dt);
    }
  }
}
