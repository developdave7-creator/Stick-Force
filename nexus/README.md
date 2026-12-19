# Nexus Stickforce: Rift Arena

[![Build & Release](https://github.com/OWNER/REPO/actions/workflows/build-release.yml/badge.svg)](https://github.com/OWNER/REPO/actions/workflows/build-release.yml)

2D stickman action-fighting game by **D-Tech Nexus Group** (founder David Mutemwa).
One TypeScript codebase → **browser**, **Windows EXE** (Electron) and **Android APK** (Capacitor). Fully offline, no accounts.

> Replace `OWNER/REPO` in the badge above with your GitHub path.

## Status — read this first

This project was written in a sandbox with **no network access and no GitHub access**. What that means honestly:

| Part | State |
|---|---|
| Combat/AI/progression/save/input logic (`src/sim`, `src/core`) | **Written and tested**: 22 automated tests pass (`npm test`), incl. a 60 s fuzz test per warrior. |
| Phaser rendering, menus, HUD, touch overlay | Written and type-checked against a stub, **never run in a browser**. Expect some visual/layout bugs on first run. |
| Electron / Capacitor / GitHub Actions config | Written, YAML validated, **never executed**. No EXE or APK has been built. |
| `package-lock.json` | **Missing** (needs network). Run `npm install` once and commit it. Dependency versions are pinned in `package.json` from memory, so if `npm install` rejects one, bump it. |
| Screenshots | None yet. Take them from the first working build. |

## Features implemented

- **4 warriors**, each with its own moves, 3 abilities incl. ultimate, stats and procedurally animated rig:
  Iron Warden (sword & shield), Arcane Mage (staff), Shadeblade (dual blades, double jump), Storm Ranger (bow).
- **Animation**: procedural skeleton with eased pose blending (idle/run/jump/fall/dash/block/hit/knockdown/get-up/dead + wind-up → active → recovery attack poses), weapons attached to the hand, weapon trails.
- **Combat**: frame-data moves, hitbox vs hurtbox overlap only, light/heavy combos, finisher, air attacks, run attacks, block, timed parry, dash i-frames, dodge credit, crits, armour, knockback, stagger/poise, launch/juggle, knockdown, projectiles (pierce), rain/meteor strikes, fields, blink, slow/freeze status, energy, cooldowns, ultimate meter.
- **Enemies**: 6 standard (grunt, striker, brute, shield, archer, mage), 2 elites (assassin, juggernaut), 3 phased bosses with summons and enrage. AI states: idle, patrol, approach, attack, block, dodge, retreat, strafe, stagger/recover.
- **Pick-ups**: health, potion, energy, shield, fury, speed, crit, elemental, ultimate crystal; active buffs shown on HUD.
- **Modes**: Story campaign (5 stages, 5 unique arenas), Arena Survival, Boss Rush, Tournament, Training.
- **Progression**: XP/levels, skill points, 8 upgrade tracks per warrior, coins, crystals, warrior unlocks, campaign rewards.
- **Save**: IndexedDB with localStorage fallback, double-buffered (backup slot), validation/repair, export/import, reset with confirmation.
- **Audio**: all SFX and music synthesised at runtime (no third-party assets).
- **Controls**: keyboard (rebindable), gamepad, multitouch overlay (pointer events, per-pointer tracking, joystick + 8 buttons, cooldown rings, size/opacity/sensitivity settings, safe-area aware, vibration).
- **Settings**: volumes, quality (low/medium/high), vibration, pause-on-blur, damage numbers, fullscreen & window size (desktop).

## Not implemented yet (known limitations)

- Warriors beyond the first four (Flame Knight, Frost Reaper, Dragon Monk, Blood Berserker, Celestial Guardian, Void Lord).
- Weapon / armour / inventory system (each warrior has one fixed weapon; there is no Weapons or Inventory menu).
- Arenas 6 and 7 (Shadow Dimension, Rift Warden's throne room); the Shadow Warrior and Elemental Warrior elites.
- Local two-player mode, story cut-scenes (stages have a text intro only), a hitbox debug view in Training.
- Repositioning touch buttons (size, opacity and joystick sensitivity are adjustable).
- The Interact key is bound but pick-ups are collected automatically by walking over them.

## Controls

| Action | PC | Gamepad | Android |
|---|---|---|---|
| Move | A/D, ←/→ | Left stick / D-pad | Joystick (swipe up = jump) |
| Jump | W / Space / ↑ | A | Jump button |
| Dash / dodge | Shift | B / RB | Dash button |
| Quick / Heavy | J / K | X / Y | ⚔ / 🔨 |
| Block / parry | L (tap just before a hit = parry) | LB / LT | 🛡 |
| Special 1 / 2 | Q / E | RT / D-pad down | ✦ / ❖ |
| Ultimate | R | Back/Select or L-stick click | ★ |
| Pause | Esc | Start | Back button |

Combos: Light, Light, Heavy = finisher · Jump + Light/Heavy = air strike · Dash + Heavy = running attack.

## Development

Requires Node 22+.

```bash
npm install            # first time; commit the generated package-lock.json
npm run dev            # browser dev server
npm test               # simulation / save / input tests
npm run typecheck
npm run build:web      # → dist/
npm run electron:dev   # run in Electron (after build)
npm run dist:win       # → release/*.exe (run on Windows)
npm run icons          # regenerate icons/splash (needs Python + Pillow)
```

Android locally (needs JDK 21 + Android SDK 35):

```bash
npm run android:debug  # generates ./android on first run, applies landscape/icons/splash, builds the APK
# → android/app/build/outputs/apk/debug/app-debug.apk
```

### Architecture

`src/sim` pure game logic (no Phaser/DOM, runs in Node tests) · `src/core` save, audio, input, bindings · `src/game` rig, VFX, arenas, UI helpers · `src/scenes` Phaser scenes · `electron/` desktop shell · `scripts/prepare-android.mjs` Capacitor customisation. Windows and Android run the same bundle.

## GitHub Actions

Workflow: `.github/workflows/build-release.yml` — triggers on push to `main`, pull requests, manual run and `v*.*.*` tags.

Jobs: **verify** (typecheck, tests, web build) → **windows** (installer + portable x64, existence/size check) · **android** (debug APK, signed release if secrets exist, `aapt2` check) · **source** ZIP · **e2e** Playwright smoke test (non-blocking until you confirm it passes) → **release** (tags only, after all builds succeed).

Download builds: Actions → a run → *Artifacts* (`windows-exe`, `android-apk`, `web-build`, `source-zip`).

### Publish a release

```bash
git add -A && git commit -m "Release 1.0.0"
git tag v1.0.0 && git push origin main --tags
```

The workflow builds everything and creates a GitHub Release with `Nexus-Stickforce-Setup-x64.exe`, `Nexus-Stickforce-Portable-x64.exe`, `Nexus-Stickforce-Android-Debug.apk`, `Nexus-Stickforce-Web.zip` (and `Nexus-Stickforce-Android-Release.apk` when signing is configured). The tag sets the app version.

### Android release signing

1. Create a keystore once: `keytool -genkeypair -v -keystore release.keystore -alias nexus -keyalg RSA -keysize 2048 -validity 10000`
2. Base64-encode it: `base64 -w0 release.keystore` (macOS: `base64 -i release.keystore`)
3. Repo → Settings → Secrets and variables → Actions → add: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

Never commit the keystore (it is git-ignored). Without the secrets only the debug APK is produced; no unsigned release APK is published. Keep a safe backup of the keystore — you need the same one for every future update.

### Android notes

The `INTERNET` permission is removed (the game is offline) and `VIBRATE` is added. If the app ever shows a blank screen on a device, set `ANDROID_KEEP_INTERNET=1` in `scripts/prepare-android.mjs` runs to restore it. This has not been tested on a device.

## Credits

All characters, effects, sounds and music are original (procedurally generated). No third-party art or audio.
