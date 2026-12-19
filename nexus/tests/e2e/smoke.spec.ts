import { test, expect } from '@playwright/test';

// End-to-end smoke test: loads the real built game, starts Training, and drives it with the keyboard.
test('game boots, menu loads, training arena responds to keyboard', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__nexus?.scene?.isActive('Menu'), null, { timeout: 30_000 });
  await page.evaluate(() => (window as any).__nexus.scene.start('Game', { mode: 'training', stage: 1 }));
  await page.waitForFunction(() => (window as any).__nexus.scene.getScene('Game')?.enc, null, { timeout: 15_000 });
  const x0 = await page.evaluate(() => (window as any).__nexus.scene.getScene('Game').enc.player.x);
  await page.keyboard.down('KeyD'); await page.waitForTimeout(600); await page.keyboard.up('KeyD');
  const x1 = await page.evaluate(() => (window as any).__nexus.scene.getScene('Game').enc.player.x);
  expect(x1).toBeGreaterThan(x0 + 40);
  // attack the training dummy
  await page.keyboard.down('KeyD'); await page.waitForTimeout(1500); await page.keyboard.up('KeyD');
  for (let i = 0; i < 6; i++) { await page.keyboard.press('KeyJ'); await page.waitForTimeout(250); }
  const hurt = await page.evaluate(() => { const w = (window as any).__nexus.scene.getScene('Game').enc.world; return w.fighters.some((f: any) => f.team === 1 && f.hp < f.maxHp); });
  expect(hurt).toBeTruthy();
  // pause + resume
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as any).__nexus.scene.isActive('Pause'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !(window as any).__nexus.scene.isActive('Pause'));
  expect(errors).toEqual([]);
});
