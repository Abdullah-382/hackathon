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

const browser = await chromium.launch({
  // Fake media lets the VOICE lane run headless: the mic prompt auto-grants and the
  // device produces a synthetic tone, so the WebRTC session is exercised for real.
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});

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

  // Tape playback has no <audio> element — the proof is the transport clock advancing
  // and the live caption strip appearing on the art.
  const clockText = async () =>
    page.evaluate(() => {
      const m = document.body.innerText.match(/(\d+:\d{2}) \/ \d+:\d{2}/);
      return m ? m[1] : null;
    });

  await btn.click();
  await page.waitForTimeout(3500);
  const t1 = await clockText();
  await page.waitForTimeout(3000);
  const t2 = await clockText();
  const caption = await page.evaluate(() => /our agent|dana/i.test(document.body.innerText));
  console.log(`clock: ${t1} -> ${t2}   caption on art: ${caption}`);
  await page.screenshot({ path: `${OUT}/landing-playing.png` });

  const advancing = t1 !== null && t2 !== null && t2 !== t1 && t2 !== '0:00';
  console.log(advancing ? 'VERIFIED: the tape is playing and the clock advances.' : 'FAILED: playback did not advance.');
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

if (mode === 'call') {
  // The true back-and-forth: a judge presses Speak and has a voice call with the agent.
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('  [console.error]', m.text().slice(0, 150));
  });

  await page.goto(`http://localhost:${PORT}/intake`, { waitUntil: 'networkidle' });
  const speak = page.getByRole('button', { name: /speak/i }).first();
  console.log('Speak button visible:', await speak.isVisible());
  await speak.click();

  // The agent talks first; give the WebRTC session time to connect and speak.
  await page.waitForTimeout(12000);
  const text = await page.evaluate(() => document.body.innerText);

  const connected = /listening|speaking|thinking/i.test(text);
  const agentSpoke = /estimator/i.test(text) && /where are you moving|questions about your move|moving from/i.test(text);
  const errored = /could not start|session dropped|held by another app|switched to text|sending silence/i.test(text);

  console.log('state chip shows live session :', connected);
  console.log('agent turn rendered           :', agentSpoke);
  console.log('error notice shown            :', errored);
  await page.screenshot({ path: `${OUT}/voice-call.png` });

  const ok = connected && !errored;
  console.log(ok ? 'VERIFIED: the browser voice call connects and runs.' : 'FAILED: the voice lane did not establish.');
  await browser.close();
  process.exit(ok ? 0 : 1);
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
