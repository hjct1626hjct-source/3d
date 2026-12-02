import * as THREE from 'three';
import { modelLoader } from '../assets/modelLoader';
import { createBossFallback } from '../assets/fallbacks';
import {
  BOSSES,
  FIELD_ENEMIES,
  NPCS,
  WEAPONS,
  type BossDef,
  type ClimateType,
  type NpcDef,
  type WeaponDef,
} from '../data/gameCatalog';
import type { LeonisController } from '../entities/LeonisController';
import { soundEffects } from '../audio/soundEffects';

interface PulseEffect {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  maxScale: number;
}

interface Combatant {
  id: string;
  name: string;
  isBoss: boolean;
  root: THREE.Group;
  modelGroup: THREE.Object3D;
  homePos: THREE.Vector3;
  mixer: THREE.AnimationMixer | null;
  idleAction: THREE.AnimationAction | null;
  attackAction: THREE.AnimationAction | null;
  materials: THREE.MeshStandardMaterial[];
  telegraphRing: THREE.Mesh;
  hp: number;
  maxHp: number;
  damage: number;
  attackRange: number;
  hitFlash: number;
  breakTimer: number;
  aiCooldown: number;
  telegraphTimer: number;
  respawnTimer: number;
  dead: boolean;
  climate: ClimateType;
}

interface NpcActor {
  def: NpcDef;
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
}

interface ChestActor {
  id: string;
  root: THREE.Group;
  opened: boolean;
  rewardWeapon: WeaponDef;
}

export interface InteractableHint {
  type: 'npc' | 'chest';
  label: string;
}

export interface BossHudStatus {
  name: string;
  hp: number;
  maxHp: number;
  isBroken: boolean;
  climate: ClimateType;
}

export interface InteractResult {
  speaker: string;
  lines: string[];
  rewardWeapon?: WeaponDef;
}

export class TestArena {
  public readonly root = new THREE.Group();
  private combatants: Combatant[] = [];
  private currentBoss: Combatant | null = null;
  private currentBossDef: BossDef = BOSSES[0];

  private npcs: NpcActor[] = [];
  private chests: ChestActor[] = [];
  private effects: PulseEffect[] = [];

  private hitstopTimer = 0;
  private onJustParryCallback?: () => void;

  constructor() {
    this.root.name = 'TestArena';
  }

  public setOnJustParry(cb: () => void): void {
    this.onJustParryCallback = cb;
  }

  public async init(scene: THREE.Scene): Promise<void> {
    scene.background = new THREE.Color(0x090d16);
    scene.fog = new THREE.FogExp2(0x090d16, 0.016);

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.8);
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

    // Perimeter Pillars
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
      const pillarGroup = new THREE.Group();
      pillarGroup.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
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

    // Load NPCs, Chests, Field Enemies, and Initial Boss in parallel
    await Promise.all([
      this.spawnNpcs(),
      this.spawnChests(),
      this.spawnFieldEnemies(),
      this.spawnBoss(BOSSES[0]),
    ]);

    scene.add(this.root);
  }

  private async spawnNpcs(): Promise<void> {
    await Promise.all(
      NPCS.map(async (def) => {
        const loaded = await modelLoader.load(def.fileName);
        const npcRoot = new THREE.Group();
        npcRoot.position.set(...def.position);
        npcRoot.lookAt(...def.lookAt);
        npcRoot.add(loaded.scene);

        let mixer: THREE.AnimationMixer | null = null;
        const idleClip = THREE.AnimationClip.findByName(loaded.animations, 'Idle');
        if (idleClip) {
          mixer = new THREE.AnimationMixer(loaded.scene);
          const action = mixer.clipAction(idleClip);
          action.setLoop(THREE.LoopRepeat, Infinity);
          action.play();
        }

        if (def.propType === 'forge') {
          this.addForgeProps(def.position);
        } else if (def.propType === 'kitchen') {
          this.addKitchenProps(def.position);
        }

        this.root.add(npcRoot);
        this.npcs.push({ def, root: npcRoot, mixer });
      }),
    );
  }

  private addForgeProps(npcPos: [number, number, number]): void {
    const forgeGroup = new THREE.Group();
    forgeGroup.position.set(npcPos[0] - 1.6, 0, npcPos[2] + 0.4);

    const anvil = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.75, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 }),
    );
    anvil.position.y = 0.375;
    anvil.castShadow = true;
    anvil.receiveShadow = true;
    forgeGroup.add(anvil);

    const furnace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.75, 1.3, 8),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: new THREE.Color(0xea580c),
        emissiveIntensity: 0.65,
        roughness: 0.8,
      }),
    );
    furnace.position.set(-1.1, 0.65, -0.5);
    furnace.castShadow = true;
    forgeGroup.add(furnace);

    this.root.add(forgeGroup);
  }

  private addKitchenProps(npcPos: [number, number, number]): void {
    const kitchenGroup = new THREE.Group();
    kitchenGroup.position.set(npcPos[0] + 1.6, 0, npcPos[2] + 0.4);

    const table = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.78, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }),
    );
    table.position.y = 0.39;
    table.castShadow = true;
    table.receiveShadow = true;
    kitchenGroup.add(table);

    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.36, 12),
      new THREE.MeshStandardMaterial({
        color: 0x475569,
        metalness: 0.6,
        roughness: 0.4,
        emissive: new THREE.Color(0xf59e0b),
        emissiveIntensity: 0.25,
      }),
    );
    pot.position.set(0, 0.96, 0);
    kitchenGroup.add(pot);

    this.root.add(kitchenGroup);
  }

  private async spawnChests(): Promise<void> {
    const chestConfigs: Array<{ id: string; pos: [number, number, number]; weapon: WeaponDef }> = [
      { id: 'chest_1', pos: [-8.2, 0, -3.2], weapon: WEAPONS[1] }, // Greatsword
      { id: 'chest_2', pos: [8.2, 0, -3.2], weapon: WEAPONS[2] }, // Twin Daggers
      { id: 'chest_3', pos: [0, 0, -14.2], weapon: WEAPONS[4] }, // Battle Axe
    ];

    await Promise.all(
      chestConfigs.map(async (cfg) => {
        const loaded = await modelLoader.load('prop_treasure_chest.glb');
        const chestRoot = new THREE.Group();
        chestRoot.position.set(...cfg.pos);
        chestRoot.lookAt(0, 0, 0);
        chestRoot.add(loaded.scene);
        this.root.add(chestRoot);

        this.chests.push({
          id: cfg.id,
          root: chestRoot,
          opened: false,
          rewardWeapon: cfg.weapon,
        });
      }),
    );
  }

  private async spawnFieldEnemies(): Promise<void> {
    await Promise.all(
      FIELD_ENEMIES.map(async (def) => {
        const combatant = await this.createCombatant({
          id: def.id,
          name: def.name,
          fileName: def.fileName,
          isBoss: false,
          position: new THREE.Vector3(...def.position),
          maxHp: def.maxHp,
          damage: def.damage,
          scale: def.scale,
          attackRange: 3.1,
          climate: 'normal',
        });
        this.combatants.push(combatant);
      }),
    );
  }

  public async switchBoss(bossDef: BossDef): Promise<void> {
    if (this.currentBoss) {
      this.root.remove(this.currentBoss.root);
      this.combatants = this.combatants.filter((c) => c !== this.currentBoss);
      this.currentBoss = null;
    }
    await this.spawnBoss(bossDef);
  }

  private async spawnBoss(bossDef: BossDef): Promise<void> {
    this.currentBossDef = bossDef;
    const boss = await this.createCombatant({
      id: bossDef.id,
      name: bossDef.name,
      fileName: bossDef.fileName,
      isBoss: true,
      position: new THREE.Vector3(0, 0, 8.5),
      maxHp: bossDef.maxHp,
      damage: bossDef.damage,
      scale: bossDef.scale,
      attackRange: 4.1,
      climate: bossDef.climate,
    });
    this.currentBoss = boss;
    this.combatants.push(boss);
  }

  private async createCombatant(opts: {
    id: string;
    name: string;
    fileName: string;
    isBoss: boolean;
    position: THREE.Vector3;
    maxHp: number;
    damage: number;
    scale: number;
    attackRange: number;
    climate: ClimateType;
  }): Promise<Combatant> {
    const loaded = await modelLoader.load(opts.fileName, createBossFallback);
    const group = new THREE.Group();
    group.position.copy(opts.position);
    group.lookAt(0, 0, 0);

    loaded.scene.scale.setScalar(opts.scale);
    group.add(loaded.scene);

    const materials: THREE.MeshStandardMaterial[] = [];
    loaded.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        materials.push(obj.material);
      }
    });

    // Red telegraph warning ring on floor
    const ringRadius = opts.isBoss ? 2.4 : 1.5;
    const ringGeo = new THREE.RingGeometry(ringRadius - 0.14, ringRadius, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const telegraphRing = new THREE.Mesh(ringGeo, ringMat);
    telegraphRing.position.y = 0.04;
    group.add(telegraphRing);

    let mixer: THREE.AnimationMixer | null = null;
    let idleAction: THREE.AnimationAction | null = null;
    let attackAction: THREE.AnimationAction | null = null;

    if (loaded.animations.length > 0) {
      mixer = new THREE.AnimationMixer(loaded.scene);
      const idleClip = THREE.AnimationClip.findByName(loaded.animations, 'Idle');
      const atkClip = THREE.AnimationClip.findByName(loaded.animations, 'Attack');
      if (idleClip) {
        idleAction = mixer.clipAction(idleClip);
        idleAction.setLoop(THREE.LoopRepeat, Infinity);
        idleAction.play();
      }
      if (atkClip) {
        attackAction = mixer.clipAction(atkClip);
        attackAction.setLoop(THREE.LoopOnce, 1);
        attackAction.clampWhenFinished = true;
      }

      mixer.addEventListener('finished', (event) => {
        if (event.action === attackAction && idleAction) {
          attackAction.fadeOut(0.15);
          idleAction.reset().setEffectiveWeight(1).fadeIn(0.15).play();
        }
      });
    }

    this.root.add(group);

    return {
      id: opts.id,
      name: opts.name,
      isBoss: opts.isBoss,
      root: group,
      modelGroup: loaded.scene,
      homePos: opts.position.clone(),
      mixer,
      idleAction,
      attackAction,
      materials,
      telegraphRing,
      hp: opts.maxHp,
      maxHp: opts.maxHp,
      damage: opts.damage,
      attackRange: opts.attackRange,
      hitFlash: 0,
      breakTimer: 0,
      aiCooldown: opts.isBoss ? 2.2 : 2.6 + Math.random() * 1.4,
      telegraphTimer: 0,
      respawnTimer: 0,
      dead: false,
      climate: opts.climate,
    };
  }

  public getNearestEnemyPosition(origin: THREE.Vector3, maxRadius: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestDistSq = maxRadius * maxRadius;

    for (const c of this.combatants) {
      if (c.dead) continue;
      const dx = c.root.position.x - origin.x;
      const dz = c.root.position.z - origin.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        best = c.root.position;
      }
    }
    return best;
  }

  public handlePlayerAttack(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    weapon: WeaponDef,
    isBurst: boolean,
  ): void {
    for (const c of this.combatants) {
      if (c.dead) continue;
      const toEnemy = c.root.position.clone().sub(origin);
      toEnemy.y = 0;
      const dist = toEnemy.length();

      if (dist <= weapon.reach) {
        toEnemy.normalize();
        const dot = forward.dot(toEnemy);
        if (dot > 0.18 || dist < 1.35) {
          const baseDmg = 120 * weapon.damageMultiplier;
          const burstMult = isBurst ? 2.5 : 1.0;
          const breakMult = c.breakTimer > 0 ? 2.0 : 1.0;
          const finalDmg = Math.round(baseDmg * burstMult * breakMult);

          c.hp = Math.max(0, c.hp - finalDmg);
          c.hitFlash = 0.22;
          soundEffects.playHit(isBurst || c.breakTimer > 0);

          const hitPoint = c.root.position.clone().add(new THREE.Vector3(0, 1.3, 0));
          this.spawnPulse(
            hitPoint,
            c.breakTimer > 0 ? 0x22d3ee : isBurst ? 0x38bdf8 : 0xf97316,
            isBurst ? 2.5 : 1.7,
            0.3,
          );

          if (c.hp <= 0) {
            c.dead = true;
            c.telegraphTimer = 0;
            c.breakTimer = 0;
            c.respawnTimer = 5.0;
            c.root.visible = false;
            this.spawnPulse(hitPoint, 0xf59e0b, 3.6, 0.5);
          }
        }
      }
    }
  }

  public handlePlayerParry(origin: THREE.Vector3): void {
    this.spawnPulse(origin, 0x38bdf8, 2.0, 0.34);
  }

  public getNearestInteractable(playerPos: THREE.Vector3): InteractableHint | null {
    let bestDist = 2.9;
    let hint: InteractableHint | null = null;

    for (const npc of this.npcs) {
      const d = npc.root.position.distanceTo(playerPos);
      if (d < bestDist) {
        bestDist = d;
        hint = { type: 'npc', label: `${npc.def.name}と話す` };
      }
    }

    for (const chest of this.chests) {
      if (chest.opened) continue;
      const d = chest.root.position.distanceTo(playerPos);
      if (d < bestDist) {
        bestDist = d;
        hint = { type: 'chest', label: '宝箱を開ける' };
      }
    }

    return hint;
  }

  public interactNearest(leonis: LeonisController): InteractResult | null {
    const playerPos = leonis.root.position;
    let bestDist = 2.9;
    let bestNpc: NpcActor | null = null;
    let bestChest: ChestActor | null = null;

    for (const npc of this.npcs) {
      const d = npc.root.position.distanceTo(playerPos);
      if (d < bestDist) {
        bestDist = d;
        bestNpc = npc;
        bestChest = null;
      }
    }

    for (const chest of this.chests) {
      if (chest.opened) continue;
      const d = chest.root.position.distanceTo(playerPos);
      if (d < bestDist) {
        bestDist = d;
        bestChest = chest;
        bestNpc = null;
      }
    }

    if (bestNpc) {
      return {
        speaker: bestNpc.def.name,
        lines: bestNpc.def.dialogue,
      };
    }

    if (bestChest) {
      bestChest.opened = true;
      bestChest.root.scale.set(1.05, 0.72, 1.05);
      leonis.addPotions(2);
      void leonis.equipWeapon(bestChest.rewardWeapon);
      soundEffects.playHeal();
      this.spawnPulse(
        bestChest.root.position.clone().add(new THREE.Vector3(0, 0.7, 0)),
        0xfbbf24,
        2.2,
        0.45,
      );
      return {
        speaker: '宝箱',
        lines: [
          `薬湯を2つと「${bestChest.rewardWeapon.name}」を見つけた。\nさっそく手になじませてみよう。`,
        ],
        rewardWeapon: bestChest.rewardWeapon,
      };
    }

    return null;
  }

  public getBossStatus(): BossHudStatus | null {
    if (!this.currentBoss) return null;
    return {
      name: this.currentBoss.name,
      hp: this.currentBoss.hp,
      maxHp: this.currentBoss.maxHp,
      isBroken: this.currentBoss.breakTimer > 0,
      climate: this.currentBossDef.climate,
    };
  }

  public getCurrentBossDef(): BossDef {
    return this.currentBossDef;
  }

  private spawnPulse(position: THREE.Vector3, colorHex: number, maxScale: number, maxAge: number): void {
    const geo = new THREE.SphereGeometry(0.45, 20, 16);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.78,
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

  public update(dt: number, leonis: LeonisController): void {
    // Hitstop freeze frame (0.08s on Just Parry)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Update NPC Idle animations
    for (const npc of this.npcs) {
      npc.mixer?.update(dt);
    }

    const playerPos = leonis.root.position;

    // Update Enemies & Boss AI
    for (const c of this.combatants) {
      if (c.dead) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.dead = false;
          c.hp = c.maxHp;
          c.root.visible = true;
          c.aiCooldown = 2.0;
          c.telegraphTimer = 0;
          c.breakTimer = 0;
        }
        continue;
      }

      c.mixer?.update(dt);

      // Break state (2.0s stun + 2.0x damage taken)
      if (c.breakTimer > 0) {
        c.breakTimer = Math.max(0, c.breakTimer - dt);
        this.applyCombatantVisuals(c, dt);
        continue;
      }

      const distToPlayer = c.root.position.distanceTo(playerPos);

      // Face player when nearby
      if (distToPlayer < 12.0 && !leonis.isDead()) {
        const dx = playerPos.x - c.root.position.x;
        const dz = playerPos.z - c.root.position.z;
        const targetYaw = Math.atan2(dx, dz);
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetYaw);
        c.root.quaternion.slerp(q, 1 - Math.exp(-6 * dt));
      }

      // Telegraph -> Attack resolution
      if (c.telegraphTimer > 0) {
        c.telegraphTimer -= dt;
        if (c.telegraphTimer <= 0) {
          c.telegraphTimer = 0;
          c.aiCooldown = c.isBoss ? 2.4 : 3.0;

          if (c.attackAction) {
            if (c.idleAction) {
              c.idleAction.fadeOut(0.1);
            }
            c.attackAction.reset().setEffectiveWeight(1).fadeIn(0.1).play();
          }

          if (distToPlayer <= c.attackRange && !leonis.isDead()) {
            if (leonis.isParryingNow()) {
              // JUST PARRY SUCCESS!
              c.breakTimer = 2.0;
              this.hitstopTimer = 0.08;
              leonis.onJustParrySuccess();
              soundEffects.playJustParry();
              const parryPos = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));
              this.spawnPulse(parryPos, 0x22d3ee, 4.0, 0.42);
              this.onJustParryCallback?.();
            } else if (!leonis.isInvulnerable()) {
              leonis.takeDamage(c.damage);
              const hitPos = playerPos.clone().add(new THREE.Vector3(0, 1.0, 0));
              this.spawnPulse(hitPos, 0xef4444, 1.8, 0.28);
            }
          }
        }
      } else if (!leonis.isDead()) {
        c.aiCooldown -= dt;
        if (c.aiCooldown <= 0 && distToPlayer <= c.attackRange + 0.6) {
          c.telegraphTimer = 0.6; // 0.6s red telegraph flash
        } else if (c.aiCooldown <= 0) {
          c.aiCooldown = 0.6;
        }
      }

      this.applyCombatantVisuals(c, dt);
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
      fx.mesh.scale.setScalar(1 + t * fx.maxScale);
      fx.material.opacity = (1 - t) * 0.7;
    }
  }

  private applyCombatantVisuals(c: Combatant, dt: number): void {
    const ringMat = c.telegraphRing.material as THREE.MeshBasicMaterial;

    if (c.telegraphTimer > 0) {
      const pulse = 0.55 + 0.45 * Math.sin((0.6 - c.telegraphTimer) * 28);
      ringMat.opacity = 0.78;
      c.telegraphRing.scale.setScalar(0.85 + (1 - c.telegraphTimer / 0.6) * 0.25);
      c.modelGroup.position.x = 0;
      for (const mat of c.materials) {
        if (!mat.userData.isSentinelCore) {
          mat.emissive.setHex(0xef4444);
          mat.emissiveIntensity = pulse * 1.4;
        }
      }
    } else if (c.breakTimer > 0) {
      ringMat.opacity = 0;
      c.modelGroup.position.x = 0;
      for (const mat of c.materials) {
        if (!mat.userData.isSentinelCore) {
          mat.emissive.setHex(0x22d3ee);
          mat.emissiveIntensity = 0.75;
        }
      }
    } else if (c.hitFlash > 0) {
      ringMat.opacity = 0;
      c.hitFlash = Math.max(0, c.hitFlash - dt);
      const shake = Math.sin(c.hitFlash * 60) * 0.06;
      c.modelGroup.position.x = shake;
      for (const mat of c.materials) {
        if (!mat.userData.isSentinelCore) {
          mat.emissive.setHex(0x38bdf8);
          mat.emissiveIntensity = (c.hitFlash / 0.22) * 1.2;
        }
      }
    } else {
      ringMat.opacity = 0;
      c.modelGroup.position.x = 0;
      for (const mat of c.materials) {
        if (!mat.userData.isSentinelCore) {
          mat.emissiveIntensity = 0;
        }
      }
    }
  }
}
