import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/sim/world.ts';
import { hitboxOf, resetIds } from '../src/sim/fighter.ts';
import { emptyIntent } from '../src/sim/types.ts';
import type { Intent } from '../src/sim/types.ts';
import { WARRIORS, IRON_WARDEN, ARCANE_MAGE, SHADEBLADE } from '../src/sim/warriors.ts';
import { ENEMIES } from '../src/sim/enemies.ts';
import { Encounter } from '../src/sim/encounter.ts';
import { defaultStats } from '../src/sim/fighter.ts';
import { defaultSave, addXp, buyUpgrade, statsFor, xpForLevel } from '../src/sim/progress.ts';
import { SaveStore, MemoryKV, sanitize } from '../src/core/save.ts';
import { intentFromKeys, DEFAULT_BINDINGS, joystickAxis, mergeIntents } from '../src/core/bindings.ts';
import { STAGES } from '../src/sim/modes.ts';

const DT = 1 / 60;
const I = (o: Partial<Intent>): Intent => ({ ...emptyIntent(), ...o });
function run(w: World, secs: number, intent: Intent | ((t: number) => Intent) = emptyIntent()) {
  for (let t = 0; t < secs; t += DT) w.step(DT, typeof intent === 'function' ? intent(t) : intent);
}
/** Press a button for one frame then release. */
function tap(w: World, k: keyof Intent, after = 0.0) { w.step(DT, I({ [k]: true } as any)); if (after) run(w, after); }
function duel(def = IRON_WARDEN, foe = 'grunt', gap = 60) {
  resetIds();
  const w = new World(1600, 7); w.noDrops = true;
  const p = w.addPlayer(def, defaultStats(), 500);
  const e = w.spawnEnemy(foe, 500 + gap, 1); e.ai = null; e.def = { ...e.def, ai: undefined };
  return { w, p, e };
}

test('startup: every warrior and enemy builds a valid fighter', () => {
  for (const d of [...WARRIORS, ...Object.values(ENEMIES)]) {
    const w = new World(); const f = w.addPlayer(d);
    assert.ok(f.hp > 0 && d.light.length >= 1 && d.heavy && d.air, d.id);
    run(w, 0.5); assert.equal(f.state, 'idle');
  }
  assert.equal(WARRIORS.length, 4);
});

test('movement: holds direction, stops on release, faces correctly, respects bounds', () => {
  const w = new World(); const p = w.addPlayer(IRON_WARDEN, defaultStats(), 800);
  run(w, 0.5, I({ move: 1 })); assert.ok(p.x > 800 + 80); assert.equal(p.facing, 1); assert.equal(p.state, 'run');
  run(w, 0.5, I({ move: -1 })); assert.equal(p.facing, -1);
  run(w, 0.5); assert.ok(Math.abs(p.vx) < 1, 'no sliding after release'); assert.equal(p.state, 'idle');
  run(w, 20, I({ move: -1 })); assert.ok(p.x >= 30, 'arena bound');
});

test('jumping: leaves ground, lands, double jump only where supported', () => {
  const w = new World(); const p = w.addPlayer(IRON_WARDEN);
  tap(w, 'jump'); run(w, 0.15); assert.ok(p.y > 0 && !p.grounded);
  tap(w, 'jump'); run(w, 0.05); assert.equal(p.jumps, 1, 'warden cannot double jump');
  run(w, 1.5); assert.ok(p.grounded && p.y === 0);
  const w2 = new World(); const s = w2.addPlayer(SHADEBLADE);
  tap(w2, 'jump'); run(w2, 0.1); tap(w2, 'jump'); assert.equal(s.jumps, 2);
});

test('hit detection: attack connects only when hitbox overlaps hurtbox', () => {
  let { w, p, e } = duel(IRON_WARDEN, 'grunt', 70);
  tap(w, 'light'); run(w, 0.6);
  assert.ok(e.hp < e.maxHp, 'in range hits');
  ({ w, p, e } = duel(IRON_WARDEN, 'grunt', 400));
  tap(w, 'light'); run(w, 0.6); assert.equal(e.hp, e.maxHp, 'out of range does not hit');
  // behind the attacker
  ({ w, p, e } = duel(IRON_WARDEN, 'grunt', -70));
  p.facing = 1; tap(w, 'light'); run(w, 0.6); assert.equal(e.hp, e.maxHp, 'wrong direction does not hit');
});

test('hitbox is only present during active frames', () => {
  const { w, p } = duel(); tap(w, 'light');
  assert.equal(hitboxOf(p), null, 'wind-up has no hitbox');
  let seen = false; for (let i = 0; i < 40; i++) { w.step(DT); if (hitboxOf(p)) seen = true; }
  assert.ok(seen); assert.equal(hitboxOf(p), null, 'recovery has no hitbox');
});

test('combo chain advances and counts', () => {
  const { w, p, e } = duel(IRON_WARDEN, 'brute', 60);
  for (let i = 0; i < 3; i++) { tap(w, 'light'); run(w, 0.36); }
  assert.ok(p.combo >= 2, 'combo counter ' + p.combo); assert.ok(e.hp < e.maxHp);
});

test('blocking reduces damage; timed block parries and stuns attacker', () => {
  let { w, p, e } = duel(IRON_WARDEN, 'grunt', 60);
  p.facing = 1; e.facing = -1; e.ai = null;
  // attacker swings while player holds block for a while (no parry)
  run(w, 0.4, I({ block: true }));
  w.step(DT, I({ block: true })); w.applyHit(e, p, ENEMIES.grunt.light[0], 1);
  assert.ok(p.hp > p.maxHp - 3, 'blocked damage is tiny');
  ({ w, p, e } = duel(IRON_WARDEN, 'grunt', 60));
  p.facing = 1; e.facing = -1; e.state = 'attack';
  w.step(DT, I({ block: true })); // block just started
  const hp = p.hp; w.applyHit(e, p, ENEMIES.grunt.light[0], 1);
  assert.equal(p.hp, hp, 'parry negates damage'); assert.ok(e.stunT > 0 || e.state === 'hit'); assert.ok(p.ult > 0);
});

test('dodge: dash grants invulnerability and ultimate credit', () => {
  const { w, p, e } = duel(IRON_WARDEN, 'grunt', 60);
  tap(w, 'dash'); assert.equal(p.state, 'dash');
  const hp = p.hp; w.applyHit(e, p, ENEMIES.grunt.light[0], 1);
  assert.equal(p.hp, hp); assert.ok(p.ult >= 10);
});

test('skills: energy consumed, cooldown enforced, denied when insufficient', () => {
  const { w, p } = duel(ARCANE_MAGE, 'grunt', 400);
  const e0 = p.energy; tap(w, 's1', 0.05);
  assert.ok(p.energy < e0, 'energy spent'); run(w, 0.6);
  const e1 = p.energy; tap(w, 's1', 0.05); assert.ok(p.energy >= e1 - 0.1, 'cooldown blocks recast');
  p.energy = 0; p.cd = {}; run(w, 0.5); tap(w, 's2', 0.1); assert.equal(p.state === 'attack', false, 'no energy -> no cast');
});

test('ultimate: cannot fire without full meter, fires and resets with it', () => {
  const { w, p, e } = duel(ARCANE_MAGE, 'grunt', 200);
  p.ult = 50; tap(w, 'ult', 0.2); assert.equal(p.move, null); assert.equal(p.ult, 50);
  p.ult = 100; tap(w, 'ult', 0.1); assert.equal(p.ult, 0); run(w, 3); assert.ok(e.hp < e.maxHp || e.dead);
});

test('projectiles hit only on overlap and pierce works', () => {
  resetIds(); const w = new World(1600, 3); w.noDrops = true;
  const p = w.addPlayer(WARRIORS[3], defaultStats(), 200);
  const a = w.spawnEnemy('grunt', 600, 1); const b = w.spawnEnemy('grunt', 800, 1);
  for (const f of [a, b]) { f.ai = null; f.def = { ...f.def, ai: undefined }; }
  p.energy = 100; tap(w, 's1'); run(w, 1.2); assert.ok(a.hp < a.maxHp && b.hp < b.maxHp, 'piercing shot hits both');
});

test('enemy AI approaches, attacks and does not stand idle forever', () => {
  resetIds(); const w = new World(1600, 11); w.noDrops = true;
  const p = w.addPlayer(IRON_WARDEN, defaultStats(), 300); const e = w.spawnEnemy('grunt', 900, 1);
  run(w, 6); assert.ok(Math.abs(e.x - p.x) < 300 || p.hp < p.maxHp, 'enemy engaged');
});

test('ranged enemies keep distance', () => {
  resetIds(); const w = new World(1600, 5); w.noDrops = true;
  const p = w.addPlayer(IRON_WARDEN, defaultStats(), 500); const e = w.spawnEnemy('archer', 620, 1);
  run(w, 3); assert.ok(Math.abs(e.x - p.x) > 200, 'archer backs away, dist=' + Math.abs(e.x - p.x));
});

test('boss changes phase as health drops, summons and enrages', () => {
  resetIds(); const w = new World(1600, 9); w.noDrops = true; w.addPlayer(IRON_WARDEN, defaultStats(), 300);
  const b = w.spawnEnemy('tyrant', 900, 1); const n0 = w.fighters.length;
  b.hp = b.maxHp * 0.6; run(w, 0.1); assert.equal(b.phase, 2); assert.ok(w.fighters.length > n0, 'summoned minions');
  b.hp = b.maxHp * 0.2; run(w, 0.1); assert.equal(b.phase, 3); assert.ok(b.enraged);
});

test('knockdown: launched enemies fall, get knocked down and stand up', () => {
  const { w, e } = duel(IRON_WARDEN, 'grunt', 60);
  e.hp = 9999; e.maxHp = 9999;
  w.applyHit(w.player, e, IRON_WARDEN.s2!, 1);
  run(w, 0.15); assert.ok(e.y > 0, 'launched'); run(w, 0.8); assert.ok(['down', 'getup', 'idle'].includes(e.state)); run(w, 1.2); assert.equal(e.state, 'idle');
});

test('campaign stage 1 can be completed by a scripted player', () => {
  const enc = new Encounter('campaign', IRON_WARDEN, defaultStats(), 1, 42);
  enc.world.noDrops = false;
  for (let t = 0; t < 240 && enc.state !== 'won' && enc.state !== 'lost'; t += DT) {
    const p = enc.player; const foe = enc.world.nearestFoe(p);
    const inp = emptyIntent();
    if (foe) { const dx = foe.x - p.x; inp.move = Math.abs(dx) > 75 ? Math.sign(dx) : 0; inp.face = Math.sign(dx); inp.light = Math.floor(t * 8) % 2 === 0; }
    p.hp = Math.max(p.hp, 40); // keep the bot alive; test is about flow, not balance
    enc.update(DT, inp);
  }
  assert.equal(enc.state, 'won'); assert.ok(enc.rewards().coins >= STAGES[0].reward.coins); assert.ok(enc.enemiesDefeated >= 7);
});

test('every mode starts and spawns something sensible', () => {
  for (const m of ['survival', 'bossrush', 'tournament', 'training'] as const) {
    const enc = new Encounter(m, ARCANE_MAGE, defaultStats(), 1, 3);
    for (let i = 0; i < 180; i++) enc.update(DT);
    assert.ok(enc.world.enemiesAlive() >= 1, m);
  }
});

test('rewards, levelling and upgrades', () => {
  const s = defaultSave(); const lv = addXp(s, xpForLevel(1) + 5);
  assert.equal(lv, 1); assert.equal(s.level, 2); assert.equal(s.skillPoints, 1);
  assert.ok(buyUpgrade(s, 'warden', 'health')); assert.equal(buyUpgrade(s, 'warden', 'health'), false, 'no points left');
  assert.ok(statsFor(s, 'warden').hpMul > 1);
  const w = new World(); const f = w.addPlayer(IRON_WARDEN, statsFor(s, 'warden')); assert.ok(f.maxHp > IRON_WARDEN.hp);
});

test('save: round-trips, survives corruption via backup, sanitises, export/import', async () => {
  const kv = new MemoryKV(); const st = new SaveStore(kv);
  st.data.coins = 123; st.data.unlocked.push('mage'); await st.save();
  st.data.coins = 456; await st.save();
  const st2 = new SaveStore(kv); const r = await st2.load(); assert.equal(r.data.coins, 456); assert.ok(!r.fresh);
  await kv.set('save', '{not json'); const st3 = new SaveStore(kv); assert.equal((await st3.load()).data.coins, 123, 'backup used');
  assert.equal(sanitize({ coins: -5, level: 'x', settings: { master: 7 } }).settings.master, 1);
  const exp = st2.exportJson(); const st4 = new SaveStore(new MemoryKV()); assert.ok(await st4.importJson(exp)); assert.equal(st4.data.coins, 456);
  assert.equal(await st4.importJson('garbage'), false);
});

test('keyboard: default mapping, simultaneous keys, no stuck input after release', () => {
  const down = new Set<string>(['KeyD', 'KeyJ', 'Space']);
  const i = intentFromKeys(down, DEFAULT_BINDINGS); assert.equal(i.move, 1); assert.ok(i.light && i.jump);
  down.clear(); const z = intentFromKeys(down, DEFAULT_BINDINGS); assert.equal(z.move, 0); assert.ok(!z.light && !z.jump);
  assert.equal(intentFromKeys(new Set(['KeyA', 'KeyD']), DEFAULT_BINDINGS).move, 0, 'opposing keys cancel');
});

test('touch maths: joystick dead-zone, analogue, neutral on release; multi-source merge', () => {
  assert.equal(joystickAxis(3, 60), 0); assert.equal(joystickAxis(60, 60), 1); assert.equal(joystickAxis(-200, 60), -1);
  const half = joystickAxis(30, 60); assert.ok(half > 0 && half < 1);
  const m = mergeIntents(I({ move: 0.4 }), I({ light: true, jump: true })); assert.ok(m.move === 0.4 && m.light && m.jump);
});

test('fuzz: random input against every enemy for 60s never breaks invariants', () => {
  let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (const def of WARRIORS) {
    const enc = new Encounter('survival', def, defaultStats(), 1, 99);
    let held: Intent = emptyIntent();
    for (let i = 0; i < 3600; i++) {
      if (i % 12 === 0) held = I({ move: rnd() < 0.3 ? 0 : rnd() < 0.5 ? -1 : 1, jump: rnd() < 0.1, light: rnd() < 0.4, heavy: rnd() < 0.15, block: rnd() < 0.15, dash: rnd() < 0.1, s1: rnd() < 0.1, s2: rnd() < 0.1, ult: rnd() < 0.05 });
      enc.player.ult = Math.max(enc.player.ult, i % 600 === 0 ? 100 : 0);
      enc.update(DT, held);
      for (const f of enc.world.fighters) {
        assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.hp), def.id + ' finite');
        assert.ok(f.x >= 29 && f.x <= 1571, 'in bounds ' + f.x); assert.ok(f.y >= 0, 'above ground');
        assert.ok(f.hp <= f.maxHp + 0.001 && f.energy >= 0 && f.energy <= f.maxEnergy + 0.001 && f.ult <= 100.001);
      }
      if (enc.state === 'lost') { enc.player.hp = enc.player.maxHp; enc.player.dead = false; enc.player.state = 'idle'; enc.state = 'fight'; }
    }
  }
});
