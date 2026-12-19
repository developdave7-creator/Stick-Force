export type ModeId = 'campaign' | 'survival' | 'bossrush' | 'tournament' | 'training';

export interface StageDef {
  id: number; name: string; arena: string; story: string; difficulty: number;
  waves: string[][]; reward: { coins: number; crystals: number; xp: number; unlock?: string };
}

export const STAGES: StageDef[] = [
  { id: 1, name: 'Ancient Battlefield', arena: 'battlefield', difficulty: 1,
    story: 'The Rift tears open above the old war fields. Its first soldiers stagger through.',
    waves: [['grunt', 'grunt'], ['grunt', 'striker', 'grunt'], ['striker', 'striker', 'grunt', 'grunt']],
    reward: { coins: 80, crystals: 2, xp: 60 } },
  { id: 2, name: 'Dark Forest', arena: 'forest', difficulty: 1.5,
    story: 'Invaders stalk the trees. Archers hide in the dark and an assassin hunts you.',
    waves: [['archer', 'grunt', 'striker'], ['archer', 'archer', 'guard'], ['assassin', 'striker', 'archer']],
    reward: { coins: 140, crystals: 3, xp: 110 } },
  { id: 3, name: 'Volcanic Arena', arena: 'volcano', difficulty: 2,
    story: 'Molten stone cracks beneath you. The Magma Tyrant claims this arena.',
    waves: [['brute', 'mage', 'striker'], ['brute', 'brute', 'archer'], ['tyrant']],
    reward: { coins: 220, crystals: 5, xp: 180, unlock: 'mage' } },
  { id: 4, name: 'Frozen Fortress', arena: 'frozen', difficulty: 2.5,
    story: 'The Rift freezes the northern keep. A Void Wraith drifts between the walls.',
    waves: [['guard', 'guard', 'mage'], ['juggernaut', 'archer', 'mage'], ['wraith']],
    reward: { coins: 300, crystals: 6, xp: 250 } },
  { id: 5, name: 'Celestial Temple', arena: 'celestial', difficulty: 3,
    story: 'At the heart of the Rift stands its Commander. End the invasion.',
    waves: [['assassin', 'brute', 'mage'], ['juggernaut', 'assassin', 'archer', 'guard'], ['commander']],
    reward: { coins: 500, crystals: 12, xp: 400 } },
];

const POOL = ['grunt', 'striker', 'archer', 'guard', 'mage', 'brute', 'assassin', 'juggernaut'];

/** Endless survival wave n (1-based). Deterministic from the seed function. */
export function survivalWave(n: number, rng: () => number): string[] {
  const tier = Math.min(POOL.length, 2 + Math.floor(n / 2));
  const count = Math.min(7, 2 + Math.floor(n / 2));
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(POOL[Math.floor(rng() * tier)]);
  if (n % 5 === 0) out.push(n % 10 === 0 ? 'wraith' : 'tyrant');
  return out;
}
export const survivalDifficulty = (n: number): number => 1 + n * 0.18;

export const BOSS_RUSH = ['tyrant', 'wraith', 'commander'];
export const TOURNAMENT: string[][] = [
  ['striker'], ['guard'], ['archer', 'mage'], ['assassin'], ['brute', 'striker'], ['juggernaut'], ['assassin', 'assassin'], ['commander'],
];
export const arenaForWave = (n: number): string => ['battlefield', 'forest', 'volcano', 'frozen', 'celestial'][(n - 1) % 5];
