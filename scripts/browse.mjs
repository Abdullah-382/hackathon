/**
 * Real-browser verification and reference capture, because assuming is what shipped a
 * silent play button twice.
 *
 *   node scripts/browse.mjs audio        drive our landing: click play, PROVE audio runs
 *   node scripts/browse.mjs shots        screenshot our landing, desktop + phone
 *   node scripts/browse.mjs pudding      screenshot the reference art at several depths
 */

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const mode = process.argv[2] ?? 'audio';
const PORT = process.argv[3] ?? '3000';
const OUT = 'shots';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();

if (mode === 'audio') {
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('  [console.error]', m.text().slice(0, 160));
  });
  page.on('pageerror', (e) => console.log('  [pageerror]', String(e).slice(0, 160)));

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/landing-before.png` });

  const btn = page.getByRole('button', { name: /play the call/i }).first();
  console.log('play button visible:', await btn.isVisible());
  await btn.click();
  await page.waitForTimeout(3500);

  const state = await page.evaluate(() => {
    const a = document.querySelector('audio');
    if (!a) return { found: false };
    return {
      found: true,
      src: a.currentSrc ? a.currentSrc.slice(0, 90) : '(none)',
      paused: a.paused,
      currentTime: a.currentTime,
      readyState: a.readyState,
      networkState: a.networkState,
      error: a.error ? `${a.error.code}: ${a.error.message}` : null,
      muted: a.muted,
      volume: a.volume,
    };
  });
  console.log('audio element:', JSON.stringify(state, null, 2));

  await page.waitForTimeout(2500);
  const t2 = await page.evaluate(() => document.querySelector('audio')?.currentTime ?? -1);
  console.log(`currentTime after 2.5s more: ${t2}`);
  await page.screenshot({ path: `${OUT}/landing-playing.png` });

  const advancing = state.found && !state.paused && t2 > state.currentTime && t2 > 1;
  console.log(advancing ? '\nVERIFIED: audio is genuinely playing and advancing.' : '\nFAILED: audio is not advancing.');
  await browser.close();
  process.exit(advancing ? 0 : 1);
}

if (mode === 'shots') {
  for (const [name, vp] of [
    ['desktop', { width: 1366, height: 850 }],
    ['phone', { width: 390, height: 844 }],
  ]) {
    const page = await browser.newPage({ viewport: vp });
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${OUT}/landing-${name}.png` });
    await page.close();
  }
  console.log('wrote landing shots');
  await browser.close();
}

if (mode === 'pudding') {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await page.goto('https://pudding.cool/2022/12/yard-sale/', {
    waitUntil: 'networkidle',
    timeout: 60000,
  });
  await page.waitForTimeout(2500);

  for (let i = 0; i < 5; i += 1) {
    await page.screenshot({ path: `${OUT}/pudding-${i}.png` });
    await page.mouse.wheel(0, 1400);
    await page.waitForTimeout(1600);
  }
  console.log('wrote pudding reference shots');
  await browser.close();
}
