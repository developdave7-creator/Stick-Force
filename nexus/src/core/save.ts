import type { SaveData } from '../sim/progress.ts';
import { defaultSave, defaultSettings } from '../sim/progress.ts';

export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export class MemoryKV implements KV {
  m = new Map<string, string>();
  async get(k: string) { return this.m.get(k) ?? null; }
  async set(k: string, v: string) { this.m.set(k, v); }
  async remove(k: string) { this.m.delete(k); }
}

/** IndexedDB key/value store with localStorage fallback. Works offline in Electron and Capacitor WebViews. */
export class BrowserKV implements KV {
  private dbp: Promise<IDBDatabase | null>;
  private name: string;
  constructor(name = 'nexus-stickforce') {
    this.name = name;
    this.dbp = new Promise((res) => {
      try {
        const r = indexedDB.open(this.name, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch { res(null); }
    });
  }
  async get(key: string): Promise<string | null> {
    const db = await this.dbp;
    if (!db) return localStorage.getItem(this.name + ':' + key);
    return new Promise((res) => {
      const rq = db.transaction('kv').objectStore('kv').get(key);
      rq.onsuccess = () => res((rq.result as string) ?? null);
      rq.onerror = () => res(null);
    });
  }
  async set(key: string, value: string): Promise<void> {
    const db = await this.dbp;
    if (!db) { localStorage.setItem(this.name + ':' + key, value); return; }
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(value, key);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  }
  async remove(key: string): Promise<void> {
    const db = await this.dbp;
    if (!db) { localStorage.removeItem(this.name + ':' + key); return; }
    await new Promise<void>((res) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(key); tx.oncomplete = () => res(); });
  }
}

const num = (v: unknown, d: number, lo = 0, hi = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

/** Validate / repair arbitrary parsed JSON into a safe SaveData. */
export function sanitize(raw: unknown): SaveData {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, any>;
  d.level = Math.floor(num(r.level, 1, 1, 60));
  d.xp = Math.floor(num(r.xp, 0));
  d.skillPoints = Math.floor(num(r.skillPoints, 0));
  d.coins = Math.floor(num(r.coins, 0));
  d.crystals = Math.floor(num(r.crystals, 0));
  d.stagesCompleted = Math.floor(num(r.stagesCompleted, 0, 0, 5));
  d.bestSurvival = Math.floor(num(r.bestSurvival, 0));
  d.bossRushBest = Math.floor(num(r.bossRushBest, 0, 0, 3));
  d.tournamentBest = Math.floor(num(r.tournamentBest, 0, 0, 8));
  if (Array.isArray(r.unlocked)) d.unlocked = Array.from(new Set(['warden', ...r.unlocked.filter((x: unknown) => typeof x === 'string')]));
  if (typeof r.selected === 'string' && d.unlocked.includes(r.selected)) d.selected = r.selected;
  if (r.upgrades && typeof r.upgrades === 'object') {
    for (const [w, ups] of Object.entries(r.upgrades as Record<string, any>)) {
      if (!ups || typeof ups !== 'object') continue;
      d.upgrades[w] = {};
      for (const [k, v] of Object.entries(ups)) (d.upgrades[w] as any)[k] = Math.floor(num(v, 0, 0, 10));
    }
  }
  const s = r.settings ?? {}; const ds = defaultSettings();
  d.settings = {
    master: num(s.master, ds.master, 0, 1), music: num(s.music, ds.music, 0, 1), sfx: num(s.sfx, ds.sfx, 0, 1),
    vibration: typeof s.vibration === 'boolean' ? s.vibration : ds.vibration,
    quality: s.quality === 'low' || s.quality === 'medium' || s.quality === 'high' ? s.quality : ds.quality,
    pauseOnBlur: typeof s.pauseOnBlur === 'boolean' ? s.pauseOnBlur : ds.pauseOnBlur,
    fullscreen: typeof s.fullscreen === 'boolean' ? s.fullscreen : ds.fullscreen,
    touchScale: num(s.touchScale, 1, 0.6, 1.6), touchOpacity: num(s.touchOpacity, 0.75, 0.2, 1),
    touchSensitivity: num(s.touchSensitivity, 1, 0.5, 2), showDamage: typeof s.showDamage === 'boolean' ? s.showDamage : true,
  };
  if (r.bindings && typeof r.bindings === 'object') {
    for (const [a, codes] of Object.entries(r.bindings as Record<string, unknown>))
      if (Array.isArray(codes)) d.bindings[a] = codes.filter((c) => typeof c === 'string').slice(0, 3) as string[];
  }
  return d;
}

export class SaveStore {
  data: SaveData = defaultSave();
  private writing: Promise<void> = Promise.resolve();
  private kv: KV;
  constructor(kv: KV) { this.kv = kv; }

  /** Loads main slot, falls back to the backup slot if the main one is missing/corrupt. */
  async load(): Promise<{ data: SaveData; fresh: boolean }> {
    for (const key of ['save', 'save.bak']) {
      const txt = await this.kv.get(key).catch(() => null);
      if (!txt) continue;
      try { this.data = sanitize(JSON.parse(txt)); return { data: this.data, fresh: false }; } catch { /* try next */ }
    }
    this.data = defaultSave();
    return { data: this.data, fresh: true };
  }

  /** Serialised, double-buffered write: backup is refreshed only with a known-good previous main. */
  save(): Promise<void> {
    const json = JSON.stringify(this.data);
    this.writing = this.writing.then(async () => {
      const prev = await this.kv.get('save').catch(() => null);
      if (prev) { try { JSON.parse(prev); await this.kv.set('save.bak', prev); } catch { /* skip */ } }
      await this.kv.set('save', json);
    }).catch(() => undefined);
    return this.writing;
  }
  flush(): Promise<void> { return this.writing; }
  async reset(): Promise<void> { this.data = defaultSave(); await this.kv.remove('save.bak'); await this.save(); }
  exportJson(): string { return JSON.stringify(this.data, null, 2); }
  async importJson(text: string): Promise<boolean> {
    try { const j = JSON.parse(text); if (!j || typeof j !== 'object' || typeof j.version !== 'number') return false; this.data = sanitize(j); await this.save(); return true; }
    catch { return false; }
  }
}
