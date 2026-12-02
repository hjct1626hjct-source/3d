export type ClimateType = 'normal' | 'heat' | 'cold' | 'storm' | 'toxic' | 'sand';

export interface WeaponDef {
  id: string;
  name: string;
  fileName: string;
  damageMultiplier: number;
  reach: number;
}

export interface BossDef {
  id: string;
  name: string;
  fileName: string;
  maxHp: number;
  damage: number;
  climate: ClimateType;
  scale: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  fileName: string;
  maxHp: number;
  damage: number;
  scale: number;
  position: [number, number, number];
}

export interface NpcDef {
  id: string;
  name: string;
  fileName: string;
  position: [number, number, number];
  lookAt: [number, number, number];
  dialogue: string[];
  propType?: 'forge' | 'kitchen';
}

export const WEAPONS: WeaponDef[] = [
  {
    id: '1h_sword',
    name: '片手剣',
    fileName: 'weapon_1h_sword.glb',
    damageMultiplier: 1.0,
    reach: 3.3,
  },
  {
    id: 'greatsword',
    name: '大剣',
    fileName: 'weapon_greatsword.glb',
    damageMultiplier: 1.35,
    reach: 3.8,
  },
  {
    id: 'twin_daggers',
    name: '双剣',
    fileName: 'weapon_twin_daggers.glb',
    damageMultiplier: 1.15,
    reach: 2.9,
  },
  {
    id: 'spear',
    name: '槍',
    fileName: 'weapon_spear.glb',
    damageMultiplier: 1.2,
    reach: 4.1,
  },
  {
    id: 'battle_axe',
    name: '戦斧',
    fileName: 'weapon_battle_axe.glb',
    damageMultiplier: 1.4,
    reach: 3.4,
  },
  {
    id: 'great_hammer',
    name: '大槌',
    fileName: 'weapon_great_hammer.glb',
    damageMultiplier: 1.5,
    reach: 3.5,
  },
];

export const BOSSES: BossDef[] = [
  {
    id: 'obsidian_knight',
    name: '黒曜の騎士',
    fileName: 'boss_obsidian_knight.glb',
    maxHp: 1800,
    damage: 160,
    climate: 'normal',
    scale: 1.25,
  },
  {
    id: 'valzark_phase1',
    name: '炎帝ヴァルザーク',
    fileName: 'valzark_phase1.glb',
    maxHp: 2200,
    damage: 190,
    climate: 'heat',
    scale: 1.35,
  },
  {
    id: 'valzark_phase2',
    name: '覚醒ヴァルザーク',
    fileName: 'valzark_phase2.glb',
    maxHp: 2600,
    damage: 220,
    climate: 'heat',
    scale: 1.4,
  },
  {
    id: 'ice_phoenix',
    name: '氷嵐鳳フェニクス',
    fileName: 'boss_ice_phoenix.glb',
    maxHp: 2000,
    damage: 175,
    climate: 'cold',
    scale: 1.35,
  },
  {
    id: 'forest_beetle',
    name: '深緑甲虫キング',
    fileName: 'boss_forest_beetle.glb',
    maxHp: 2100,
    damage: 170,
    climate: 'normal',
    scale: 1.35,
  },
  {
    id: 'sand_worm',
    name: '砂海の大蟲',
    fileName: 'boss_sand_worm.glb',
    maxHp: 2200,
    damage: 185,
    climate: 'sand',
    scale: 1.3,
  },
  {
    id: 'toxic_hydra',
    name: '猛毒ヒュドラ',
    fileName: 'boss_toxic_hydra.glb',
    maxHp: 2300,
    damage: 190,
    climate: 'toxic',
    scale: 1.3,
  },
  {
    id: 'storm_core',
    name: '雷嵐核コア',
    fileName: 'boss_storm_core.glb',
    maxHp: 2400,
    damage: 200,
    climate: 'storm',
    scale: 1.35,
  },
];

export const FIELD_ENEMIES: EnemyDef[] = [
  {
    id: 'goblin',
    name: 'ゴブリン',
    fileName: 'enemy_goblin.glb',
    maxHp: 420,
    damage: 90,
    scale: 1.0,
    position: [-12.5, 0, 8.5],
  },
  {
    id: 'ice_wolf',
    name: '氷狼',
    fileName: 'enemy_ice_wolf.glb',
    maxHp: 480,
    damage: 105,
    scale: 1.05,
    position: [-15.0, 0, -2.0],
  },
  {
    id: 'toxic_slime',
    name: '毒スライム',
    fileName: 'enemy_toxic_slime.glb',
    maxHp: 380,
    damage: 85,
    scale: 1.1,
    position: [-10.0, 0, -13.5],
  },
  {
    id: 'magma_golem',
    name: '溶岩ゴーレム',
    fileName: 'enemy_magma_golem.glb',
    maxHp: 620,
    damage: 125,
    scale: 1.15,
    position: [12.5, 0, 8.5],
  },
  {
    id: 'thunder_hawk',
    name: '雷鷹',
    fileName: 'enemy_thunder_hawk.glb',
    maxHp: 440,
    damage: 100,
    scale: 1.05,
    position: [15.0, 0, -2.0],
  },
  {
    id: 'sand_scorpion',
    name: '砂サソリ',
    fileName: 'enemy_sand_scorpion.glb',
    maxHp: 520,
    damage: 115,
    scale: 1.05,
    position: [10.0, 0, -13.5],
  },
];

// 1吹き出し2行以内（45〜55文字目安・ゲーム用語なし）
export const NPCS: NpcDef[] = [
  {
    id: 'baldo',
    name: 'バルド',
    fileName: 'npc_baldo_rigged.glb',
    position: [-6.5, 0, -4.5],
    lookAt: [0, 0, 0],
    propType: 'forge',
    dialogue: [
      '鍛えた刃は嘘をつかねえ。相手が赤く光ったら\nよく見て弾き返すんだ、いいな。',
      '広場の宝箱には別の武器もしまってある。\n手になじむ一振りを試してみるといい。',
    ],
  },
  {
    id: 'miina',
    name: 'ミィナ',
    fileName: 'npc_miina_rigged.glb',
    position: [6.5, 0, -4.5],
    lookAt: [0, 0, 0],
    propType: 'kitchen',
    dialogue: [
      'お帰りなさい、レオニス！温かい薬湯を\n用意してあるから、無理は禁物だよ。',
      '光る力を使いすぎると体力を削ってしまうわ。\n苦しくなったらすぐに休んでね。',
    ],
  },
  {
    id: 'elder',
    name: '長老',
    fileName: 'npc_elder.glb',
    position: [0, 0, -11.5],
    lookAt: [0, 0, 0],
    dialogue: [
      '空の色が変わる日は、強大な魔物が\n目を覚ます前触れじゃ。油断するでないぞ。',
    ],
  },
  {
    id: 'guard',
    name: '衛兵',
    fileName: 'npc_guard.glb',
    position: [-4.2, 0, -10.8],
    lookAt: [0, 0, 8],
    dialogue: [
      '奥の黒曜の騎士は一撃が重い。赤い兆しが\n見えたら、すぐ身構えるのがコツだ。',
    ],
  },
  {
    id: 'villager_m',
    name: '村人',
    fileName: 'npc_villager_m.glb',
    position: [4.5, 0, -10.5],
    lookAt: [0, 0, 0],
    dialogue: [
      '外周にも魔物がうろついているみたいだ。\n囲まれる前に距離を取ってくれよ。',
    ],
  },
  {
    id: 'villager_f',
    name: '村娘',
    fileName: 'npc_villager_f.glb',
    position: [8.5, 0, -8.5],
    lookAt: [0, 0, 0],
    dialogue: [
      'ルクスちゃん、いつも一緒でかわいいね。\nあなたの背中をずっと見守っているみたい。',
    ],
  },
];
