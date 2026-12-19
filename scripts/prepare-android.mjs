// Prepares the Capacitor Android project: generates it if missing, syncs the web build,
// then applies the settings Capacitor does not manage (landscape, permissions, icons, splash, version).
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, readdirSync, copyFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';

const root = process.cwd();
const run = (c) => execSync(c, { stdio: 'inherit', cwd: root });
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = (process.env.APP_VERSION || pkg.version).replace(/^v/, '');
const versionCode = Number(process.env.VERSION_CODE || process.env.GITHUB_RUN_NUMBER || 1);

if (!existsSync(join(root, 'android'))) run('npx cap add android');
run('npx cap sync android');

const res = join(root, 'android/app/src/main/res');
const manifestPath = join(root, 'android/app/src/main/AndroidManifest.xml');

// --- manifest: landscape, permissions ---
let m = readFileSync(manifestPath, 'utf8');
if (!m.includes('screenOrientation')) m = m.replace(/<activity\b/, '<activity\n            android:screenOrientation="sensorLandscape"');
if (!m.includes('android:hardwareAccelerated')) m = m.replace(/<activity\b/, '<activity\n            android:hardwareAccelerated="true"');
// the game is fully offline: only keep VIBRATE (haptics). Set ANDROID_KEEP_INTERNET=1 to retain INTERNET.
if (!process.env.ANDROID_KEEP_INTERNET) m = m.replace(/\s*<uses-permission android:name="android.permission.INTERNET"\s*\/>/g, '');
if (!m.includes('android.permission.VIBRATE')) m = m.replace('</manifest>', '    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>');
writeFileSync(manifestPath, m);

// --- icons ---
const src = join(root, 'resources/android');
for (const d of readdirSync(src)) {
  if (!d.startsWith('mipmap-')) continue;
  mkdirSync(join(res, d), { recursive: true });
  for (const f of readdirSync(join(src, d))) copyFileSync(join(src, d, f), join(res, d, f));
}
mkdirSync(join(res, 'values'), { recursive: true });
writeFileSync(join(res, 'values/ic_launcher_background.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#05060C</color>\n</resources>\n');

// --- splash: replace every generated splash.png with the landscape art ---
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
for (const f of walk(res)) if (f.endsWith('splash.png')) copyFileSync(join(src, 'splash.png'), f);

// --- MainActivity: immersive fullscreen, cut-out support, keep screen on ---
const actDir = join(root, 'android/app/src/main/java/com/dtechnexus/stickforce');
mkdirSync(actDir, { recursive: true });
writeFileSync(join(actDir, 'MainActivity.java'), `package com.dtechnexus.stickforce;

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.hide(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }
}
`);

// --- version ---
const gradlePath = join(root, 'android/app/build.gradle');
let g = readFileSync(gradlePath, 'utf8');
g = g.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`).replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);
writeFileSync(gradlePath, g);
console.log(`Android project ready (version ${version}, code ${versionCode}).`);
