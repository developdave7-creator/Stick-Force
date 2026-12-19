import type { Def, Intent } from './types.ts';
import { emptyIntent } from './types.ts';
import { World } from './world.ts';
import type { Stats } from './fighter.ts';
import type { ModeId } from './modes.ts';
import { BOSS_RUSH, TOURNAMENT, STAGES, survivalDifficulty, survivalWave } from './modes.ts';
import { ALL_ENEMIES } from './enemies.ts';

export type EncState = 'intro' | 'fight' | 'between' | 'won' | 'lost';

export interface Rewards { xp: number; coins: number; crystals: number }

export class Encounter {
  world: World;
  mode: ModeId;
  stage: number;
  state: EncState = 'intro';
  wave = 0;
  totalWaves = 0;
  timer = 1.2;
  elapsed = 0;
  xp = 0; coins = 0; crystals = 0;
  enemiesDefeated = 0;
  private lastKills = 0;
  private spawnedIds: string[] = [];

  constructor(mode: ModeId, warrior: Def, stats: Stats, stage = 1, seed = Date.now() & 0xffff) {
    this.mode = mode; this.stage = stage;
    this.world = new World(1600, seed);
    this.world.addPlayer(warrior, stats, 400);
    this.world.difficulty = mode === 'campaign' ? STAGES[stage - 1].difficulty : 1;
    if (mode === 'campaign') this.totalWaves = STAGES[stage - 1].waves.length;
    else if (mode === 'bossrush') this.totalWaves = BOSS_RUSH.length;
    else if (mode === 'tournament') this.totalWaves = TOURNAMENT.length;
    if (mode === 'training') { this.state = 'fight'; this.spawnDummy(); this.world.noDrops = false; }
  }

  get player() { return this.world.player!; }

  private waveList(n: number): string[] {
    switch (this.mode) {
      case 'campaign': return STAGES[this.stage - 1].waves[n];
      case 'survival': return survivalWave(n + 1, this.world.rng);
      case 'bossrush': return [BOSS_RUSH[n]];
      case 'tournament': return TOURNAMENT[n];
      default: return [];
    }
  }

  private spawnWave(): void {
    const w = this.world;
    if (this.mode === 'survival') w.difficulty = survivalDifficulty(this.wave + 1);
    if (this.mode === 'bossrush') w.difficulty = 1 + this.wave * 0.5;
    if (this.mode === 'tournament') w.difficulty = 1 + this.wave * 0.3;
    const list = this.waveList(this.wave);
    list.forEach((id, i) => {
      const side = (i + this.wave) % 2 === 0 ? 1 : -1;
      const x = this.player.x + side * (550 + i * 90);
      const f = w.spawnEnemy(id, x >= 60 && x <= w.width - 60 ? x : this.player.x - side * (550 + i * 90));
      this.spawnedIds.push(id + f.id);
    });
    this.state = 'fight';
  }

  private spawnDummy(): void {
    const d = this.world.spawnEnemy('grunt', 900);
    d.def = { ...d.def, hp: 9999, ai: undefined, poise: 99 }; d.maxHp = 9999; d.hp = 9999; d.ai = null;
  }

  update(dt: number, intent: Intent = emptyIntent()): void {
    const w = this.world;
    if (this.state === 'won' || this.state === 'lost') { w.step(dt, emptyIntent()); return; }
    this.elapsed += dt;
    w.step(dt, this.state === 'intro' ? emptyIntent() : intent);
    const killsNow = w.kills;
    if (killsNow > this.lastKills) {
      for (const f of w.fighters) if (f.dead && f.team === 1 && !(f as any)._counted) {
        (f as any)._counted = true; this.enemiesDefeated++;
        this.xp += f.def.xp; this.coins += f.def.coins; if (f.def.kind !== 'enemy') this.crystals += 2;
      }
      this.lastKills = killsNow;
    }
    if (this.mode === 'training') {
      if (w.enemiesAlive() === 0) this.spawnDummy();
      if (this.player.dead) { this.player.hp = this.player.maxHp; this.player.dead = false; this.player.state = 'idle'; }
      this.player.energy = this.player.maxEnergy; this.player.ult = Math.max(this.player.ult, 100);
      return;
    }
    if (this.player.dead && this.player.deadT > 1.4) { this.state = 'lost'; return; }
    if (this.state === 'intro') { this.timer -= dt; if (this.timer <= 0) this.spawnWave(); }
    else if (this.state === 'fight' && w.enemiesAlive() === 0) {
      this.wave++;
      if (this.mode === 'survival') { this.state = 'between'; this.timer = 2; this.xp += 10 * this.wave; this.coins += 8 * this.wave; }
      else if (this.wave >= this.totalWaves) { this.state = 'won'; this.grantClear(); }
      else { this.state = 'between'; this.timer = 1.8; }
    } else if (this.state === 'between') { this.timer -= dt; if (this.timer <= 0) this.spawnWave(); }
  }

  private grantClear(): void {
    if (this.mode === 'campaign') { const r = STAGES[this.stage - 1].reward; this.xp += r.xp; this.coins += r.coins; this.crystals += r.crystals; }
    else if (this.mode === 'bossrush') { this.xp += 300; this.coins += 400; this.crystals += 8; }
    else if (this.mode === 'tournament') { this.xp += 250; this.coins += 300; this.crystals += 6; }
  }

  /** Waves cleared in survival (the wave number reached = wave index). */
  get survivalReached(): number { return this.wave; }

  rewards(): Rewards { return { xp: Math.round(this.xp), coins: Math.round(this.coins), crystals: this.crystals }; }
  knownEnemy(id: string): boolean { return id in ALL_ENEMIES; }
}
