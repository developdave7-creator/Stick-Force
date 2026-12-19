import type { AIProfile, Def } from './types.ts';
import { mv } from './moves.ts';

const ai = (o: Partial<AIProfile> = {}): AIProfile => ({
  range: [70, 110], aggression: 0.8, block: 0.25, dodge: 0.15, cdMin: 0.6, cdMax: 1.4,
  heavyChance: 0.25, specialChance: 0.0, retreatHp: 0.0, ranged: false, turtle: false, patrol: true, ...o,
});

const E = (d: Partial<Def> & Pick<Def, 'id' | 'name' | 'light' | 'heavy' | 'air'>): Def => ({
  title: 'Rift Invader', kind: 'enemy', color: 0xe06a6a, accent: 0xffb0b0, weapon: 'blade',
  hp: 60, armor: 0, speed: 160, energy: 999, energyRegen: 999, dmg: 1, crit: 0.03, atkSpeed: 1,
  jumpV: 850, doubleJump: false, poise: 0, scale: 1, xp: 10, coins: 6, blurb: '', fightingStyle: 'Melee',
  ai: ai(), ...d,
});

const air = mv({ id: 'e_air', anim: 'dive', damage: 6, air: true, yOff: -20, height: 120 });

export const ENEMIES: Record<string, Def> = {
  grunt: E({ id: 'grunt', name: 'Rift Grunt', hp: 55, speed: 150, xp: 8, coins: 5,
    light: [mv({ id: 'g_l', damage: 6, reach: 70, startup: 0.22, recovery: 0.4 })],
    heavy: mv({ id: 'g_h', anim: 'slam', damage: 12, reach: 80, startup: 0.4, recovery: 0.5, stun: 2, knock: 300 }), air }),
  striker: E({ id: 'striker', name: 'Rift Striker', hp: 45, speed: 255, color: 0xe0a24a, xp: 10, coins: 6,
    ai: ai({ aggression: 0.95, dodge: 0.35, cdMin: 0.3, cdMax: 0.9, heavyChance: 0.1 }),
    light: [mv({ id: 'st_l', anim: 'stab', damage: 5, reach: 75, startup: 0.1, active: 0.06, recovery: 0.2 })],
    heavy: mv({ id: 'st_h', anim: 'flurry', damage: 4, hits: 3, reach: 80, startup: 0.2, active: 0.2, recovery: 0.4 }), air }),
  brute: E({ id: 'brute', name: 'Rift Brute', hp: 170, speed: 110, armor: 20, poise: 1, scale: 1.2, weapon: 'club', color: 0xb55a5a, xp: 24, coins: 14,
    ai: ai({ aggression: 0.6, block: 0.1, dodge: 0, cdMin: 1.0, cdMax: 2.0, heavyChance: 0.5 }),
    light: [mv({ id: 'b_l', anim: 'slam', damage: 11, reach: 90, startup: 0.35, recovery: 0.5, knock: 340 })],
    heavy: mv({ id: 'b_h', anim: 'slam', sfx: 'heavy', damage: 24, reach: 110, startup: 0.55, recovery: 0.7, stun: 3, knock: 520, launch: 260 }), air }),
  guard: E({ id: 'guard', name: 'Shieldbearer', hp: 90, armor: 25, speed: 130, weapon: 'swordshield', color: 0x6a8ab5, xp: 16, coins: 9,
    ai: ai({ block: 0.85, dodge: 0, turtle: true, cdMin: 1.2, cdMax: 2.2 }),
    light: [mv({ id: 'gd_l', anim: 'stab', damage: 8, reach: 85, startup: 0.25, recovery: 0.4 })],
    heavy: mv({ id: 'gd_h', anim: 'rush', kind: 'rush', damage: 10, speed: 520, active: 0.3, startup: 0.3, recovery: 0.4, knock: 420, stun: 2 }), air }),
  archer: E({ id: 'archer', name: 'Rift Archer', hp: 40, speed: 150, weapon: 'bow', color: 0x7bb56a, xp: 14, coins: 8,
    ai: ai({ range: [380, 620], ranged: true, aggression: 0.5, dodge: 0.3, block: 0, cdMin: 1.1, cdMax: 2.0, heavyChance: 0 }),
    light: [mv({ id: 'a_l', kind: 'projectile', anim: 'shoot', style: 'arrow', sfx: 'arrow', damage: 7, speed: 760, startup: 0.5, active: 0.03, recovery: 0.4 })],
    heavy: mv({ id: 'a_h', kind: 'projectile', anim: 'shoot', style: 'arrow', sfx: 'arrow', damage: 7, speed: 760, startup: 0.5, recovery: 0.4 }), air }),
  mage: E({ id: 'mage', name: 'Rift Mage', hp: 50, speed: 140, weapon: 'staff', color: 0xb56ad0, xp: 18, coins: 10,
    ai: ai({ range: [320, 560], ranged: true, aggression: 0.4, dodge: 0.2, block: 0, specialChance: 0.35, cdMin: 1.2, cdMax: 2.2, heavyChance: 0 }),
    light: [mv({ id: 'mg_l', kind: 'projectile', anim: 'cast', style: 'fire', sfx: 'fire', damage: 9, speed: 520, startup: 0.55, active: 0.04, recovery: 0.4 })],
    heavy: mv({ id: 'mg_h', kind: 'projectile', anim: 'cast', style: 'fire', sfx: 'fire', damage: 9, speed: 520, startup: 0.55, recovery: 0.4 }),
    s1: mv({ id: 'mg_s1', kind: 'area', anim: 'cast', style: 'arcane', sfx: 'magic', damage: 12, reach: 150, height: 130, yOff: -20, startup: 0.7, active: 0.1, recovery: 0.4, cooldown: 6, stun: 2, knock: 300 }), air }),
  // --- elites ---
  assassin: E({ id: 'assassin', name: 'Elite Assassin', title: 'Elite', hp: 130, speed: 290, color: 0x6a4ab5, xp: 40, coins: 25, weapon: 'daggers',
    ai: ai({ aggression: 1, dodge: 0.5, block: 0.2, cdMin: 0.4, cdMax: 1.0, specialChance: 0.4, heavyChance: 0.2 }),
    light: [mv({ id: 'as_l1', damage: 8, reach: 72, startup: 0.1, recovery: 0.14 }), mv({ id: 'as_l2', anim: 'slash2', damage: 8, reach: 72, startup: 0.1, recovery: 0.14 })],
    heavy: mv({ id: 'as_h', anim: 'flurry', damage: 5, hits: 4, reach: 85, startup: 0.2, active: 0.3, recovery: 0.4 }),
    s1: mv({ id: 'as_s1', kind: 'blink', anim: 'stab', style: 'shadow', sfx: 'blink', damage: 16, reach: 95, startup: 0.2, recovery: 0.3, cooldown: 5, stun: 2 }), air }),
  juggernaut: E({ id: 'juggernaut', name: 'Armoured Juggernaut', title: 'Elite', hp: 360, armor: 45, speed: 120, poise: 2, scale: 1.35, weapon: 'club', color: 0x8a4a4a, xp: 70, coins: 40,
    ai: ai({ aggression: 0.7, block: 0.1, dodge: 0, cdMin: 1.0, cdMax: 1.8, heavyChance: 0.5, specialChance: 0.4 }),
    light: [mv({ id: 'j_l', anim: 'slam', damage: 14, reach: 100, startup: 0.35, recovery: 0.45, knock: 360 })],
    heavy: mv({ id: 'j_h', anim: 'slam', sfx: 'heavy', damage: 28, reach: 120, startup: 0.6, recovery: 0.7, stun: 3, knock: 560, launch: 300 }),
    s1: mv({ id: 'j_s1', kind: 'area', anim: 'slam', style: 'earth', sfx: 'explosion', damage: 22, reach: 240, height: 70, yOff: -20, startup: 0.7, active: 0.1, recovery: 0.6, cooldown: 7, stun: 3, launch: 400 }), air }),
};

const bossAI = (o: Partial<AIProfile> = {}) => ai({ aggression: 0.8, block: 0.1, dodge: 0.1, cdMin: 0.8, cdMax: 1.5, heavyChance: 0.35, specialChance: 0.5, patrol: false, ...o });

export const BOSSES: Record<string, Def> = {
  tyrant: E({ id: 'tyrant', name: 'Magma Tyrant', title: 'Boss', kind: 'boss', hp: 900, armor: 30, speed: 130, poise: 2, scale: 1.7, weapon: 'club', color: 0xd9552a, accent: 0xffb347, xp: 220, coins: 150,
    ai: bossAI({ range: [90, 140] }),
    light: [mv({ id: 'ty_l1', anim: 'slam', style: 'fire', damage: 14, reach: 120, startup: 0.4, recovery: 0.45, knock: 360 }), mv({ id: 'ty_l2', anim: 'slash2', style: 'fire', damage: 16, reach: 125, startup: 0.35, recovery: 0.5, knock: 380 })],
    heavy: mv({ id: 'ty_h', anim: 'slam', style: 'fire', sfx: 'heavy', damage: 32, reach: 140, height: 150, startup: 0.65, recovery: 0.7, stun: 3, knock: 600, launch: 300 }),
    s1: mv({ id: 'ty_s1', label: 'Ground Slam', kind: 'area', anim: 'slam', style: 'earth', sfx: 'explosion', damage: 26, reach: 320, height: 80, yOff: -20, startup: 0.8, active: 0.1, recovery: 0.6, cooldown: 6, stun: 3, launch: 460 }),
    s2: mv({ id: 'ty_s2', label: 'Meteor Rain', kind: 'rain', anim: 'cast', style: 'fire', sfx: 'explosion', damage: 20, count: 5, radius: 110, startup: 0.8, active: 0.2, recovery: 0.6, cooldown: 10, stun: 3 }), air }),
  wraith: E({ id: 'wraith', name: 'Void Wraith', title: 'Boss', kind: 'boss', hp: 800, armor: 20, speed: 200, poise: 2, scale: 1.5, weapon: 'blade', color: 0x7a5ad9, accent: 0xc7a6ff, xp: 260, coins: 170,
    ai: bossAI({ range: [90, 130], aggression: 0.9 }),
    light: [mv({ id: 'wr_l1', style: 'void', damage: 12, reach: 110, startup: 0.22, recovery: 0.3 }), mv({ id: 'wr_l2', anim: 'slash2', style: 'void', damage: 14, reach: 110, startup: 0.22, recovery: 0.3 })],
    heavy: mv({ id: 'wr_h', anim: 'flurry', style: 'void', damage: 8, hits: 4, reach: 120, startup: 0.4, active: 0.4, recovery: 0.5, stun: 2 }),
    s1: mv({ id: 'wr_s1', label: 'Rift Step', kind: 'blink', anim: 'stab', style: 'void', sfx: 'blink', damage: 22, reach: 110, startup: 0.3, recovery: 0.3, cooldown: 5, stun: 3 }),
    s2: mv({ id: 'wr_s2', label: 'Void Orbs', kind: 'projectile', anim: 'cast', style: 'void', sfx: 'magic', damage: 16, speed: 640, startup: 0.5, recovery: 0.4, cooldown: 4, stun: 2 }), air }),
  commander: E({ id: 'commander', name: 'Rift Commander', title: 'Final Boss', kind: 'boss', hp: 1300, armor: 40, speed: 170, poise: 3, scale: 1.6, weapon: 'blade', color: 0xe03a5a, accent: 0xffd36b, xp: 500, coins: 350,
    ai: bossAI({ range: [100, 150], aggression: 0.9, specialChance: 0.6 }),
    light: [mv({ id: 'cm_l1', damage: 15, reach: 125, startup: 0.25, recovery: 0.3 }), mv({ id: 'cm_l2', anim: 'slash2', damage: 17, reach: 125, startup: 0.25, recovery: 0.3 }), mv({ id: 'cm_l3', anim: 'stab', damage: 20, reach: 140, startup: 0.3, recovery: 0.4, knock: 420 })],
    heavy: mv({ id: 'cm_h', anim: 'slam', style: 'fire', sfx: 'heavy', damage: 34, reach: 150, height: 150, startup: 0.55, recovery: 0.6, stun: 3, knock: 620, launch: 300 }),
    s1: mv({ id: 'cm_s1', label: 'Rift Shockwave', kind: 'area', anim: 'slam', style: 'void', sfx: 'explosion', damage: 28, reach: 340, height: 90, yOff: -20, startup: 0.7, active: 0.1, recovery: 0.5, cooldown: 6, stun: 3, launch: 480 }),
    s2: mv({ id: 'cm_s2', label: 'Rift Barrage', kind: 'rain', anim: 'cast', style: 'void', sfx: 'magic', damage: 22, count: 7, radius: 100, startup: 0.7, active: 0.2, recovery: 0.5, cooldown: 9, stun: 3 }), air }),
};

export const ALL_ENEMIES: Record<string, Def> = { ...ENEMIES, ...BOSSES };

/** Difficulty multipliers (difficulty 1 = baseline). */
export function scaleEnemy(def: Def, difficulty: number): Def {
  const d = Math.max(0, difficulty - 1);
  return { ...def, hp: Math.round(def.hp * (1 + 0.28 * d)), dmg: def.dmg * (1 + 0.16 * d), speed: def.speed * (1 + 0.03 * d) };
}
