import * as THREE from 'three';

export interface WeaponVisualRefs {
  root: THREE.Group;
  hiltSocket: THREE.Group;
  emissiveMaterials: THREE.MeshStandardMaterial[];
}

export function createSwordFallback(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'BlazeSword_Fallback';

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    metalness: 0.85,
    roughness: 0.2,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.75,
    roughness: 0.35,
  });

  const energyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color(0x0ea5e9),
    emissiveIntensity: 0.9,
    metalness: 0.3,
    roughness: 0.2,
  });
  energyMat.userData.isBurstEmissive = true;

  // Grip
  const gripGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.22, 10);
  const grip = new THREE.Mesh(gripGeo, darkMetalMat);
  grip.position.y = 0.0;
  root.add(grip);

  // Pommel
  const pommelGeo = new THREE.OctahedronGeometry(0.036, 0);
  const pommel = new THREE.Mesh(pommelGeo, darkMetalMat);
  pommel.position.y = -0.13;
  root.add(pommel);

  // Crossguard
  const guardGeo = new THREE.BoxGeometry(0.22, 0.035, 0.055);
  const guard = new THREE.Mesh(guardGeo, darkMetalMat);
  guard.position.y = 0.12;
  root.add(guard);

  // Crossguard core (Lux docks near here during Burst Gear)
  const coreGeo = new THREE.OctahedronGeometry(0.032, 0);
  const core = new THREE.Mesh(coreGeo, energyMat);
  core.position.set(0, 0.12, 0.032);
  root.add(core);

  // Hilt socket for Lux Burst Gear docking
  const hiltSocket = new THREE.Group();
  hiltSocket.name = 'WeaponHiltSocket';
  hiltSocket.position.set(0, 0.12, 0.06);
  root.add(hiltSocket);

  // Blade
  const bladeGeo = new THREE.BoxGeometry(0.068, 0.92, 0.016);
  const blade = new THREE.Mesh(bladeGeo, steelMat);
  blade.position.y = 0.6;
  root.add(blade);

  // Energy fuller strip along blade
  const fullerGeo = new THREE.BoxGeometry(0.018, 0.82, 0.02);
  const fuller = new THREE.Mesh(fullerGeo, energyMat);
  fuller.position.y = 0.58;
  root.add(fuller);

  // Blade tip
  const tipGeo = new THREE.ConeGeometry(0.038, 0.16, 4);
  tipGeo.rotateY(Math.PI / 4);
  const tip = new THREE.Mesh(tipGeo, steelMat);
  tip.position.y = 1.14;
  root.add(tip);

  return root;
}

export function createLuxFallback(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'LuxLantern_Fallback';

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.8,
    roughness: 0.25,
  });

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: new THREE.Color(0x00d8ff),
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.1,
  });
  crystalMat.userData.isLuxCore = true;

  // Inner glowing crystal
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), crystalMat);
  root.add(crystal);

  // Top & bottom lantern caps
  const capGeo = new THREE.CylinderGeometry(0.05, 0.11, 0.06, 6);
  const topCap = new THREE.Mesh(capGeo, frameMat);
  topCap.position.y = 0.13;
  root.add(topCap);

  const botCap = new THREE.Mesh(capGeo, frameMat);
  botCap.rotation.x = Math.PI;
  botCap.position.y = -0.13;
  root.add(botCap);

  // Outer ring
  const ringGeo = new THREE.TorusGeometry(0.15, 0.012, 8, 24);
  const ring = new THREE.Mesh(ringGeo, frameMat);
  ring.rotation.x = Math.PI / 2;
  ring.name = 'LuxHaloRing';
  root.add(ring);

  // Vertical struts
  const strutGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const strut = new THREE.Mesh(strutGeo, frameMat);
    strut.position.set(Math.cos(angle) * 0.1, 0, Math.sin(angle) * 0.1);
    root.add(strut);
  }

  return root;
}

export function createBossFallback(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'SentinelBoss_Fallback';

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.7,
    roughness: 0.35,
  });

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: new THREE.Color(0xea580c),
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  coreMat.userData.isSentinelCore = true;

  // Pedestal / lower body
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.1, 8), armorMat);
  base.position.y = 0.55;
  root.add(base);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 0.75), armorMat);
  torso.position.y = 1.55;
  root.add(torso);

  // Core
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
  core.position.set(0, 1.58, 0.4);
  root.add(core);

  // Head / visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.45), armorMat);
  head.position.y = 2.3;
  root.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.06), coreMat);
  visor.position.set(0, 2.32, 0.22);
  root.add(visor);

  // Shoulders
  const shoulderGeo = new THREE.BoxGeometry(0.42, 0.48, 0.52);
  const leftShoulder = new THREE.Mesh(shoulderGeo, armorMat);
  leftShoulder.position.set(-0.78, 1.85, 0);
  root.add(leftShoulder);

  const rightShoulder = new THREE.Mesh(shoulderGeo, armorMat);
  rightShoulder.position.set(0.78, 1.85, 0);
  root.add(rightShoulder);

  return root;
}
