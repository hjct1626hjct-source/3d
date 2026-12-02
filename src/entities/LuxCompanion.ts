import * as THREE from 'three';
import { modelLoader } from '../assets/modelLoader';
import { createLuxFallback } from '../assets/fallbacks';
import type { LeonisController } from './LeonisController';

export class LuxCompanion {
  public readonly root = new THREE.Group();
  private visualRoot: THREE.Object3D | null = null;
  private haloRing: THREE.Object3D | null = null;
  private light: THREE.PointLight;
  private coreMaterials: THREE.MeshStandardMaterial[] = [];

  private elapsed = 0;
  private readonly shoulderOffset = new THREE.Vector3(-0.52, 1.56, -0.45);
  private readonly targetPos = new THREE.Vector3();
  private readonly hiltPos = new THREE.Vector3();
  private readonly hiltQuat = new THREE.Quaternion();
  private readonly targetScale = new THREE.Vector3(1, 1, 1);

  constructor() {
    this.root.name = 'LuxCompanionRoot';
    this.light = new THREE.PointLight(0x38bdf8, 1.8, 7.5, 1.6);
    this.light.castShadow = false;
    this.root.add(this.light);
  }

  public async init(): Promise<void> {
    const loaded = await modelLoader.load('lux.glb', createLuxFallback);
    this.visualRoot = loaded.scene;
    this.root.add(this.visualRoot);

    this.haloRing = this.visualRoot.getObjectByName('LuxHaloRing') ?? null;

    this.visualRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        if (obj.material.userData.isLuxCore || obj.material.emissiveIntensity > 0) {
          this.coreMaterials.push(obj.material);
        }
      }
    });

    // Initial position
    this.root.position.set(-0.52, 1.56, -0.45);
  }

  public update(dt: number, leonis: LeonisController): void {
    this.elapsed += dt;
    const burst = leonis.isBurstActive();

    if (burst && leonis.getWeaponHiltWorldPosition(this.hiltPos)) {
      // Dock to weapon hilt during Burst Gear
      this.root.position.lerp(this.hiltPos, 1 - Math.exp(-22 * dt));

      if (leonis.getWeaponHiltWorldQuaternion(this.hiltQuat)) {
        this.root.quaternion.slerp(this.hiltQuat, 1 - Math.exp(-18 * dt));
      }

      this.targetScale.setScalar(0.58);
      this.root.scale.lerp(this.targetScale, 1 - Math.exp(-16 * dt));
    } else {
      // Follow behind Leonis's right shoulder with sine-wave float
      const bobY = Math.sin(this.elapsed * 2.6) * 0.12;
      const swayX = Math.cos(this.elapsed * 1.4) * 0.04;

      this.targetPos
        .copy(this.shoulderOffset)
        .add(new THREE.Vector3(swayX, bobY, 0))
        .applyQuaternion(leonis.root.quaternion)
        .add(leonis.root.position);

      this.root.position.lerp(this.targetPos, 1 - Math.exp(-7.5 * dt));
      this.root.quaternion.slerp(leonis.root.quaternion, 1 - Math.exp(-6 * dt));

      this.targetScale.setScalar(1.0);
      this.root.scale.lerp(this.targetScale, 1 - Math.exp(-10 * dt));
    }

    // Rotate halo ring & intensify cyan glow during Burst Gear
    if (this.haloRing) {
      this.haloRing.rotation.z += dt * (burst ? 6.5 : 1.4);
    }

    const targetLightIntensity = burst ? 5.8 : 1.8;
    const targetLightDistance = burst ? 11.0 : 7.0;
    this.light.intensity = THREE.MathUtils.lerp(
      this.light.intensity,
      targetLightIntensity,
      1 - Math.exp(-10 * dt),
    );
    this.light.distance = THREE.MathUtils.lerp(
      this.light.distance,
      targetLightDistance,
      1 - Math.exp(-10 * dt),
    );

    const targetEmissive = burst ? 4.8 : 1.8;
    for (const mat of this.coreMaterials) {
      mat.emissiveIntensity = THREE.MathUtils.lerp(
        mat.emissiveIntensity,
        targetEmissive,
        1 - Math.exp(-10 * dt),
      );
    }
  }
}
