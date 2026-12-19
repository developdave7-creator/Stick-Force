import type { Def } from './types.ts';
import { mv } from './moves.ts';

const W = (d: Omit<Def, 'kind' | 'poise' | 'scale' | 'xp' | 'coins'> & Partial<Def>): Def =>
  ({ kind: 'warrior', poise: 0, scale: 1, xp: 0, coins: 0, ...d });

export const IRON_WARDEN: Def = W({
  id: 'warden', name: 'Iron Warden', title: 'Heavy Warrior', color: 0xc9d4e6, accent: 0x4fa3ff,
  weapon: 'swordshield', hp: 160, armor: 30, speed: 250, energy: 100, energyRegen: 7, dmg: 1.0,
  crit: 0.06, atkSpeed: 1.0, jumpV: 900, doubleJump: false,
  blurb: 'Armoured swordsman. Blocks, parries and crushes with shield and sword.',
  fightingStyle: 'Defensive counter-fighter',
  light: [
    mv({ id: 'w_l1', anim: 'slash', damage: 9, reach: 88, startup: 0.1, active: 0.08, recovery: 0.16 }),
    mv({ id: 'w_l2', anim: 'slash2', damage: 10, reach: 90, startup: 0.1, active: 0.08, recovery: 0.16 }),
    mv({ id: 'w_l3', anim: 'stab', damage: 13, reach: 105, knock: 320, startup: 0.14, active: 0.08, recovery: 0.26 }),
  ],
  heavy: mv({ id: 'w_h', anim: 'slam', sfx: 'heavy', damage: 28, reach: 100, height: 120, knock: 430, stun: 2, startup: 0.34, active: 0.1, recovery: 0.42 }),
  air: mv({ id: 'w_a', anim: 'dive', damage: 13, reach: 85, height: 120, yOff: -20, air: true, startup: 0.08, active: 0.14, recovery: 0.12 }),
  s1: mv({ id: 'w_s1', label: 'Shield Rush', kind: 'rush', anim: 'rush', style: 'shield', sfx: 'heavy', damage: 15, reach: 70, knock: 620, stun: 2, startup: 0.16, active: 0.5, recovery: 0.25, speed: 680, cost: 20, cooldown: 5 }),
  s2: mv({ id: 'w_s2', label: 'Earthbreaker', kind: 'area', anim: 'slam', style: 'earth', sfx: 'explosion', damage: 32, reach: 230, height: 70, yOff: -20, knock: 320, launch: 520, stun: 3, startup: 0.46, active: 0.1, recovery: 0.4, cost: 30, cooldown: 9 }),
  ult: mv({ id: 'w_u', label: 'Aegis Storm', kind: 'field', anim: 'cast', style: 'shield', sfx: 'magic', damage: 14, radius: 270, duration: 4, hits: 1, knock: 260, stun: 3, startup: 0.5, active: 0.2, recovery: 0.3, ultimate: true }),
});

export const ARCANE_MAGE: Def = W({
  id: 'mage', name: 'Arcane Mage', title: 'Magic Warrior', color: 0xb78cff, accent: 0xff7a30,
  weapon: 'staff', hp: 100, armor: 8, speed: 235, energy: 140, energyRegen: 11, dmg: 1.0,
  crit: 0.08, atkSpeed: 1.0, jumpV: 900, doubleJump: false,
  blurb: 'Elemental caster with projectiles, freezing novas and falling meteors.',
  fightingStyle: 'Zoning spell-slinger',
  light: [
    mv({ id: 'm_l1', anim: 'slash', style: 'arcane', damage: 7, reach: 78, startup: 0.1, active: 0.07, recovery: 0.16 }),
    mv({ id: 'm_l2', anim: 'slash2', style: 'arcane', damage: 7, reach: 80, startup: 0.1, active: 0.07, recovery: 0.16 }),
    mv({ id: 'm_l3', kind: 'projectile', anim: 'cast', style: 'arcane', sfx: 'magic', damage: 10, speed: 760, startup: 0.14, active: 0.04, recovery: 0.22 }),
  ],
  heavy: mv({ id: 'm_h', label: 'Fireball', kind: 'projectile', anim: 'cast', style: 'fire', sfx: 'fire', damage: 24, speed: 560, knock: 380, stun: 2, startup: 0.36, active: 0.05, recovery: 0.3 }),
  air: mv({ id: 'm_a', kind: 'projectile', anim: 'cast', style: 'lightning', sfx: 'lightning', damage: 11, speed: 820, air: true, startup: 0.08, active: 0.04, recovery: 0.14 }),
  s1: mv({ id: 'm_s1', label: 'Arc Bolt', kind: 'projectile', anim: 'cast', style: 'lightning', sfx: 'lightning', damage: 22, speed: 980, knock: 300, stun: 2, startup: 0.2, active: 0.04, recovery: 0.2, cost: 15, cooldown: 1.6 }),
  s2: mv({ id: 'm_s2', label: 'Frost Nova', kind: 'area', anim: 'cast', style: 'ice', sfx: 'ice', damage: 14, reach: 250, height: 120, yOff: -10, knock: 220, stun: 3, slow: 3, startup: 0.35, active: 0.1, recovery: 0.3, cost: 30, cooldown: 8 }),
  ult: mv({ id: 'm_u', label: 'Meteorfall', kind: 'rain', anim: 'cast', style: 'fire', sfx: 'explosion', damage: 40, count: 7, radius: 135, knock: 360, launch: 420, stun: 4, startup: 0.55, active: 0.2, recovery: 0.5, ultimate: true }),
});

export const SHADEBLADE: Def = W({
  id: 'shade', name: 'Shadeblade', title: 'Shadow Assassin', color: 0x8a7bff, accent: 0xe03a6f,
  weapon: 'daggers', hp: 90, armor: 6, speed: 310, energy: 110, energyRegen: 9, dmg: 1.0,
  crit: 0.2, atkSpeed: 1.2, jumpV: 940, doubleJump: true,
  blurb: 'Fast dual-blade assassin. Teleports, backstabs and lands critical combos.',
  fightingStyle: 'Rushdown hit-and-run',
  light: [
    mv({ id: 's_l1', anim: 'slash', damage: 6, reach: 72, startup: 0.06, active: 0.06, recovery: 0.1 }),
    mv({ id: 's_l2', anim: 'slash2', damage: 6, reach: 72, startup: 0.06, active: 0.06, recovery: 0.1 }),
    mv({ id: 's_l3', anim: 'flurry', damage: 9, reach: 82, hits: 2, startup: 0.08, active: 0.12, recovery: 0.18 }),
  ],
  heavy: mv({ id: 's_h', anim: 'flurry', style: 'shadow', damage: 7, hits: 3, reach: 86, knock: 240, stun: 2, startup: 0.2, active: 0.24, recovery: 0.3 }),
  air: mv({ id: 's_a', anim: 'dive', damage: 10, reach: 80, height: 120, yOff: -20, air: true, startup: 0.06, active: 0.12, recovery: 0.1 }),
  s1: mv({ id: 's_s1', label: 'Blink Strike', kind: 'blink', anim: 'stab', style: 'shadow', sfx: 'blink', damage: 24, reach: 100, knock: 340, stun: 3, startup: 0.1, active: 0.1, recovery: 0.2, cost: 20, cooldown: 4 }),
  s2: mv({ id: 's_s2', label: 'Shadow Flurry', kind: 'melee', anim: 'flurry', style: 'shadow', sfx: 'sword', damage: 5, hits: 6, reach: 95, knock: 120, stun: 2, startup: 0.15, active: 0.6, recovery: 0.25, cost: 30, cooldown: 8 }),
  ult: mv({ id: 's_u', label: 'Nightfall', kind: 'area', anim: 'slam', style: 'void', sfx: 'explosion', damage: 28, reach: 420, height: 160, yOff: -10, hits: 3, knock: 300, launch: 380, stun: 4, startup: 0.5, active: 0.6, recovery: 0.4, ultimate: true }),
});

export const STORM_RANGER: Def = W({
  id: 'ranger', name: 'Storm Ranger', title: 'Ranged Warrior', color: 0x7de3c4, accent: 0xffe14d,
  weapon: 'bow', hp: 105, armor: 10, speed: 265, energy: 120, energyRegen: 10, dmg: 1.0,
  crit: 0.12, atkSpeed: 1.0, jumpV: 920, doubleJump: false,
  blurb: 'Archer who controls lightning, traps and long-range firepower.',
  fightingStyle: 'Kiting marksman',
  light: [
    mv({ id: 'r_l1', kind: 'projectile', anim: 'shoot', style: 'arrow', sfx: 'arrow', damage: 7, speed: 1150, startup: 0.1, active: 0.03, recovery: 0.1 }),
    mv({ id: 'r_l2', kind: 'projectile', anim: 'shoot', style: 'arrow', sfx: 'arrow', damage: 7, speed: 1150, startup: 0.08, active: 0.03, recovery: 0.1 }),
    mv({ id: 'r_l3', kind: 'projectile', anim: 'shoot', style: 'arrow', sfx: 'arrow', damage: 10, speed: 1200, knock: 260, startup: 0.1, active: 0.03, recovery: 0.2 }),
  ],
  heavy: mv({ id: 'r_h', label: 'Charged Arrow', kind: 'projectile', anim: 'shoot', style: 'lightning', sfx: 'lightning', damage: 26, speed: 1450, pierce: true, knock: 420, stun: 2, startup: 0.46, active: 0.04, recovery: 0.28 }),
  air: mv({ id: 'r_a', kind: 'projectile', anim: 'shoot', style: 'arrow', sfx: 'arrow', damage: 9, speed: 1150, air: true, startup: 0.08, active: 0.03, recovery: 0.12 }),
  s1: mv({ id: 'r_s1', label: 'Piercing Shot', kind: 'projectile', anim: 'shoot', style: 'lightning', sfx: 'lightning', damage: 28, speed: 1700, pierce: true, knock: 340, stun: 3, startup: 0.22, active: 0.04, recovery: 0.2, cost: 20, cooldown: 4 }),
  s2: mv({ id: 'r_s2', label: 'Thunder Snare', kind: 'area', anim: 'cast', style: 'lightning', sfx: 'lightning', damage: 12, reach: 150, offsetX: 190, height: 130, yOff: -20, knock: 60, stun: 3, freeze: 1.7, startup: 0.25, active: 0.1, recovery: 0.25, cost: 25, cooldown: 9 }),
  ult: mv({ id: 'r_u', label: 'Tempest Volley', kind: 'rain', anim: 'shoot', style: 'arrow', sfx: 'lightning', damage: 17, count: 14, radius: 80, knock: 200, stun: 3, startup: 0.5, active: 0.2, recovery: 0.4, ultimate: true }),
});

export const WARRIORS: Def[] = [IRON_WARDEN, ARCANE_MAGE, SHADEBLADE, STORM_RANGER];
export const WARRIOR_BY_ID: Record<string, Def> = Object.fromEntries(WARRIORS.map((w) => [w.id, w]));

/** Coin cost to unlock each warrior (Iron Warden is free). */
export const UNLOCK_COST: Record<string, number> = { warden: 0, mage: 400, shade: 800, ranger: 1200 };
