import Phaser from 'phaser';
import './style.css';
import { svc } from './game/services.ts';
import { BootScene, MenuScene, StageScene, WarriorScene, UpgradeScene, CreditsScene, SettingsScene, ResultsScene, PauseScene } from './scenes/menus.ts';
import { GameScene } from './scenes/game.ts';
import { TouchControls } from './core/input.ts';
import { audio } from './core/audio.ts';

const game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: 1280, height: 720, backgroundColor: '#05060c',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, MenuScene, StageScene, WarriorScene, UpgradeScene, SettingsScene, CreditsScene, GameScene, ResultsScene, PauseScene],
  input: { activePointers: 6 }, render: { antialias: true, powerPreference: 'high-performance' }, fps: { target: 60 },
  disableContextMenu: true,
});
(window as any).__nexus = game; // used by the e2e smoke test

// first gesture unlocks audio on every platform
const unlock = () => audio.unlock();
['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.addEventListener(e, unlock, { once: false, passive: true }));

// Touch layer must exist even if the first scene is a menu
svc.touch = new TouchControls(document.getElementById('app')!);

// Desktop (Electron): flush the save before the window closes
window.nexusDesktop?.onBeforeQuit(() => { void svc.store.flush().then(() => svc.store.save()).then(() => window.nexusDesktop?.flushed()); });

// Android (Capacitor): hardware back button + pause/resume lifecycle
if (window.Capacitor?.isNativePlatform?.()) {
  void import('@capacitor/app').then(({ App }) => {
    void App.addListener('backButton', () => { if (svc.onBack) svc.onBack(); else void App.exitApp(); });
    void App.addListener('appStateChange', ({ isActive }: { isActive: boolean }) => {
      if (!isActive) { audio.suspend(); void svc.store.save(); const gs: any = game.scene.getScene('Game'); if (gs?.scene?.isActive?.()) gs.setPause(true); }
      else audio.resume();
    });
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) void svc.store.save(); });
