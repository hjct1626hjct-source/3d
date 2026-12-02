import * as THREE from 'three';
import { modelLoader } from '../assets/modelLoader';
import { createBossFallback } from '../assets/fallbacks';

interface PulseEffect {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  maxScale: number;
}

export class TestArena {
  public readonly root = new THREE.Group();
  private sentinelRoot = new THREE.Group();
  private sentinelPos = new THREE.Vector3(0, 0, 7.5);
  private sentinelHitFlash = 0;
  private sentinelMaterials: THREE.MeshStandardMaterial[] = [];
  private effects: PulseEffect[] = [];

  constructor() {
    this.root.name = 'TestArena';
  }

  public async init(scene: THREE.Scene): Promise<void> {
    scene.background = new THREE.Color(0x090d16);
    scene.fog = new THREE.FogExp2(0x090d16, 0.017);

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75);
    this.root.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xf8fafc, 2.1);
    dirLight.position.set(12, 22, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 65;
    const d = 26;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    this.root.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-14, 9, -16);
    this.root.add(rimLight);

    // Arena Floor
    const floorGeo = new THREE.CylinderGeometry(23.5, 24.5, 0.8, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.72,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.4;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Subtle Grid & Concentric Rings
    const grid = new THREE.GridHelper(44, 44, 0x1e3a5f, 0x172033);
    grid.position.y = 0.01;
    this.root.add(grid);

    const ringRadii = [6, 13, 21.5];
    for (const r of ringRadii) {
      const ringGeo = new THREE.RingGeometry(r - 0.06, r + 0.06, 72);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: r === 21.5 ? 0x0284c7 : 0x1e3a8a,
        transparent: true,
        opacity: r === 21.5 ? 0.55 : 0.3,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.015;
      this.root.add(ring);
    }

    // Perimeter Monolith Pillars
    const pillarCount = 8;
    const pillarGeo = new THREE.BoxGeometry(1.4, 6.2, 1.4);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.3,
    });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 1.4,
    });

    for (let i = 0; i < pillarCount; i++) {
      const angle = (i / pillarCount) * Math.PI * 2 + Math.PI / 8;
      const dist = 22.5;
      const px = Math.cos(angle) * dist;
      const pz = Math.sin(angle) * dist;

      const pillarGroup = new THREE.Group();
      pillarGroup.position.set(px, 0, pz);
      pillarGroup.lookAt(0, 0, 0);

      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.y = 3.1;
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      pillarGroup.add(pillar);

      const runeBand = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.14, 1.46), runeMat);
      runeBand.position.y = 4.5;
      pillarGroup.add(runeBand);

      this.root.add(pillarGroup);
    }

    // Training Sentinel Boss (uses modelLoader with fallback)
    const bossLoaded = await modelLoader.load('boss.glb', createBossFallback);
    this.sentinelRoot.position.copy(this.sentinelPos);
    this.sentinelRoot.rotation.y = Math.PI;
    this.sentinelRoot.add(bossLoaded.scene);

    bossLoaded.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        this.sentinelMaterials.push(obj.material);
      }
    });

    this.root.add(this.sentinelRoot);
    scene.add(this.root);
  }

  public handlePlayerAttack(origin: THREE.Vector3, forward: THREE.Vector3, isBurst: boolean): void {
    const toSentinel = this.sentinelPos.clone().sub(origin);
    toSentinel.y = 0;
    const dist = toSentinel.length();

    if (dist <= 3.1) {
      toSentinel.normalize();
      const dot = forward.dot(toSentinel);
      if (dot > 0.25) {
        this.sentinelHitFlash = 0.22;
        const hitPoint = this.sentinelPos.clone().add(new THREE.Vector3(0, 1.35, 0));
        this.spawnPulse(hitPoint, isBurst ? 0x38bdf8 : 0xf97316, isBurst ? 2.6 : 1.7, 0.32);
      }
    }
  }

  public handlePlayerParry(origin: THREE.Vector3): void {
    this.spawnPulse(origin, 0x38bdf8, 2.2, 0.38);
  }

  private spawnPulse(position: THREE.Vector3, colorHex: number, maxScale: number, maxAge: number): void {
    const geo = new THREE.SphereGeometry(0.45, 20, 16);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.75,
      wireframe: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(position);
    this.root.add(mesh);

    this.effects.push({
      mesh,
      material: mat,
      age: 0,
      maxAge,
      maxScale,
    });
  }

  public update(dt: number): void {
    // Sentinel hit flash decay
    if (this.sentinelHitFlash > 0) {
      this.sentinelHitFlash = Math.max(0, this.sentinelHitFlash - dt);
      const shake = Math.sin(this.sentinelHitFlash * 60) * 0.06;
      this.sentinelRoot.position.x = this.sentinelPos.x + shake;
      for (const mat of this.sentinelMaterials) {
        if (!mat.userData.isSentinelCore) {
          mat.emissive.setHex(0x38bdf8);
          mat.emissiveIntensity = (this.sentinelHitFlash / 0.22) * 1.2;
        }
      }
    } else {
      this.sentinelRoot.position.x = this.sentinelPos.x;
      for (const mat of this.sentinelMaterials) {
        if (!mat.userData.isSentinelCore) {
          mat.emissiveIntensity = 0;
        }
      }
    }

    // Update pulse VFX
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      const t = fx.age / fx.maxAge;
      if (t >= 1) {
        this.root.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        fx.material.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      const scale = 1 + t * fx.maxScale;
      fx.mesh.scale.setScalar(scale);
      fx.material.opacity = (1 - t) * 0.65;
    }
  }
}
