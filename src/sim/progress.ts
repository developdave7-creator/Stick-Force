import type { Stats } from './fighter.ts';
import { defaultStats } from './fighter.ts';

export type UpgradeId = 'health' | 'damage' | 'armor' | 'crit' | 'speed' | 'energy' | 'special' | 'ultimate';
export const UPGRADES: { id: UpgradeId; name: string; max: number; desc: string }[] = [
  { id: 'health', name: 'Max Health', max: 10, desc: '+8% health per rank' },
  { id: 'damage', name: 'Attack Damage', max: 10, desc: '+6% damage per rank' },
  { id: 'armor', name: 'Armour', max: 10, desc: '+4 armour per rank' },
  { id: 'crit', name: 'Critical Chance', max: 10, desc: '+1.5% crit per rank' },
  { id: 'speed', name: 'Attack Speed', max: 10, desc: '+3% attack speed per rank' },
  { id: 'energy', name: 'Energy Regeneration', max: 10, desc: '+8% regen per rank' },
  { id: 'special', name: 'Special Damage', max: 10, desc: '+7% ability damage per rank' },
  { id: 'ultimate', name: 'Ultimate Damage', max: 10, desc: '+8% ultimate damage per rank' },
];

export interface SaveData {
  version: number;
  level: number; xp: number; skillPoints: number;
  coins: number; crystals: number;
  unlocked: string[];
  selected: string;
  upgrades: Record<string, Partial<Record<UpgradeId, number>>>;
  stagesCompleted: number;       // highest completed campaign stage (0..5)
  bestSurvival: number;          // best wave reached
  bossRushBest: number;
  tournamentBest: number;
  settings: Settings;
  bindings: Record<string, string[]>;
}

export interface Settings {
  master: number; music: number; sfx: number; vibration: boolean;
  quality: 'low' | 'medium' | 'high';
  pauseOnBlur: boolean; fullscreen: boolean;
  touchScale: number; touchOpacity: number; touchSensitivity: number;
  showDamage: boolean;
}

export const defaultSettings = (): Settings => ({
  master: 0.8, music: 0.5, sfx: 0.9, vibration: true, quality: 'high', pauseOnBlur: true,
  fullscreen: false, touchScale: 1, touchOpacity: 0.75, touchSensitivity: 1, showDamage: true,
});

export const defaultSave = (): SaveData => ({
  version: 1, level: 1, xp: 0, skillPoints: 0, coins: 0, crystals: 0,
  unlocked: ['warden'], selected: 'warden', upgrades: {}, stagesCompleted: 0,
  bestSurvival: 0, bossRushBest: 0, tournamentBest: 0, settings: defaultSettings(), bindings: {},
});

export const xpForLevel = (level: number): number => Math.round(100 * Math.pow(level, 1.4));

/** Adds XP, handles level-ups (1 skill point each). Returns levels gained. */
export function addXp(s: SaveData, xp: number): number {
  s.xp += Math.max(0, Math.floor(xp));
  let gained = 0;
  while (s.xp >= xpForLevel(s.level) && s.level < 60) {
    s.xp -= xpForLevel(s.level); s.level++; s.skillPoints++; gained++;
  }
  return gained;
}

export const upgradeCost = (rank: number): number => 1 + Math.floor(rank / 3);

export function buyUpgrade(s: SaveData, warrior: string, id: UpgradeId): boolean {
  const def = UPGRADES.find((u) => u.id === id); if (!def) return false;
  const cur = s.upgrades[warrior]?.[id] ?? 0;
  const cost = upgradeCost(cur);
  if (cur >= def.max || s.skillPoints < cost) return false;
  s.skillPoints -= cost;
  (s.upgrades[warrior] ??= {})[id] = cur + 1;
  return true;
}

export function statsFor(s: SaveData, warrior: string): Stats {
  const u = s.upgrades[warrior] ?? {};
  const st = defaultStats();
  st.hpMul = 1 + 0.08 * (u.health ?? 0);
  st.dmgMul = 1 + 0.06 * (u.damage ?? 0);
  st.armorAdd = 4 * (u.armor ?? 0);
  st.critAdd = 0.015 * (u.crit ?? 0);
  st.atkSpeedMul = 1 + 0.03 * (u.speed ?? 0);
  st.regenMul = 1 + 0.08 * (u.energy ?? 0);
  st.specialMul = 1 + 0.07 * (u.special ?? 0);
  st.ultMul = 1 + 0.08 * (u.ultimate ?? 0);
  return st;
}

export function unlockWarrior(s: SaveData, id: string, cost: number): boolean {
  if (s.unlocked.includes(id)) return false;
  if (s.coins < cost) return false;
  s.coins -= cost; s.unlocked.push(id); return true;
}
