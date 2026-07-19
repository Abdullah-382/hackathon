import { describe, it, expect } from 'vitest';
import { CallRecorder } from './recorder';

const RATE = 16_000;

/** `seconds` of constant-value pcm_16000 audio, base64 encoded. */
function audio(value: number, seconds: number): string {
  const samples = Math.round(RATE * seconds);
  const buf = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i += 1) buf.writeInt16LE(value, i * 2);
  return buf.toString('base64');
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function parse(wav: Buffer) {
  return {
    riff: wav.toString('ascii', 0, 4),
    wave: wav.toString('ascii', 8, 12),
    format: wav.readUInt16LE(20),
    channels: wav.readUInt16LE(22),
    sampleRate: wav.readUInt32LE(24),
    bitsPerSample: wav.readUInt16LE(34),
    dataSize: wav.readUInt32LE(40),
    declaredSize: wav.readUInt32LE(4),
  };
}

/** Value on a channel at a given second. left = negotiator, right = counterparty. */
function sampleAt(wav: Buffer, second: number, channel: 'left' | 'right'): number {
  const offset = 44 + Math.floor(second * RATE) * 4 + (channel === 'left' ? 0 : 2);
  return offset + 1 < wav.length ? wav.readInt16LE(offset) : 0;
}

describe('CallRecorder — header', () => {
  it('starts empty', () => {
    expect(new CallRecorder().isEmpty).toBe(true);
  });

  it('writes a valid 16kHz 16-bit stereo WAV header', () => {
    const r = new CallRecorder();
    r.add('negotiator', audio(1000, 0.1));
    const h = parse(r.toWav());

    expect(h.riff).toBe('RIFF');
    expect(h.wave).toBe('WAVE');
    expect(h.format).toBe(1);
    expect(h.channels).toBe(2);
    expect(h.sampleRate).toBe(RATE);
    expect(h.bitsPerSample).toBe(16);
  });

  it('declares sizes consistent with its payload', () => {
    const r = new CallRecorder();
    r.add('negotiator', audio(1000, 0.1));
    const wav = r.toWav();
    const h = parse(wav);

    expect(h.dataSize).toBe(wav.length - 44);
    expect(h.declaredSize).toBe(wav.length - 8);
    expect(h.dataSize % 4).toBe(0); // whole stereo frames only
  });

  it('ignores empty chunks', () => {
    const r = new CallRecorder();
    r.add('negotiator', '');
    expect(r.isEmpty).toBe(true);
  });
});

describe('CallRecorder — channels', () => {
  it('puts the negotiator LEFT and leaves the other channel silent', () => {
    const r = new CallRecorder();
    r.add('negotiator', audio(5000, 0.1));
    const wav = r.toWav();

    expect(sampleAt(wav, 0.01, 'left')).toBe(5000);
    expect(sampleAt(wav, 0.01, 'right')).toBe(0);
  });

  it('puts the counterparty RIGHT', () => {
    const r = new CallRecorder();
    r.add('counterparty', audio(-4000, 0.1));
    const wav = r.toWav();

    expect(sampleAt(wav, 0.01, 'right')).toBe(-4000);
    expect(sampleAt(wav, 0.01, 'left')).toBe(0);
  });
});

describe('CallRecorder — the timeline is wall-clock, not byte count', () => {
  it('does not inflate a fast burst into a long file', async () => {
    // The real failure this guards: ElevenLabs delivers ~8s of speech in ~1s of wall
    // time. Concatenating chunks turned a 55s call into a 132s file.
    const r = new CallRecorder();
    for (let i = 0; i < 8; i += 1) r.add('negotiator', audio(1000, 1)); // 8s of audio…
    await wait(120); // …arriving in ~0.1s

    const wav = r.toWav();
    const seconds = (wav.length - 44) / 4 / RATE;

    // The final turn has no successor to truncate against, so it plays out in full —
    // but nothing beyond its own audio is invented.
    expect(seconds).toBeLessThanOrEqual(8.2);
  });

  it('lets cross-talk overlap — the channels are separate, so nothing collides', async () => {
    // An earlier policy truncated a turn the moment the OTHER side spoke, which chopped
    // words mid-syllable at every handover. The two speakers live on separate stereo
    // channels; overlap is what a real phone call sounds like.
    const r = new CallRecorder();
    r.add('negotiator', audio(3000, 10));
    await wait(500);
    r.add('counterparty', audio(-3000, 1));

    const wav = r.toWav();
    expect(sampleAt(wav, 0.1, 'left')).toBe(3000);
    // The negotiator's turn keeps playing on its own channel while the reply lands.
    expect(sampleAt(wav, 5, 'left')).toBe(3000);
    expect(sampleAt(wav, 0.7, 'right')).toBe(-3000);
  });

  it('a REAL barge-in (endTurn) caps the interrupted turn where it was cut', async () => {
    const r = new CallRecorder();
    r.add('negotiator', audio(3000, 10)); // 10s generated in a burst
    await wait(300);
    r.endTurn('negotiator'); // ElevenLabs says: this turn was interrupted here
    r.add('counterparty', audio(-3000, 1));

    const wav = r.toWav();
    expect(sampleAt(wav, 0.1, 'left')).toBe(3000);
    // Cut at ~0.3s + 450ms grace, far short of the 10s that was generated.
    expect(sampleAt(wav, 3, 'left')).toBe(0);
  });

  it('places a reply after the turn it answers', async () => {
    const r = new CallRecorder();
    r.add('counterparty', audio(-2000, 0.4));
    await wait(600);
    r.add('negotiator', audio(2000, 0.4));

    const wav = r.toWav();
    expect(sampleAt(wav, 0.1, 'right')).toBe(-2000);
    expect(sampleAt(wav, 0.1, 'left')).toBe(0);
    expect(sampleAt(wav, 0.7, 'left')).toBe(2000);
  });

  it('endTurn closes a turn so the next chunk starts a new segment', async () => {
    const r = new CallRecorder();
    r.add('negotiator', audio(1000, 0.2));
    r.endTurn('negotiator');
    await wait(400);
    r.add('negotiator', audio(2000, 0.2));

    const wav = r.toWav();
    // The second turn lands at its own wall-clock offset, not appended to the first.
    expect(sampleAt(wav, 0.45, 'left')).toBe(2000);
  });

  it('reports duration in wall-clock seconds', async () => {
    const r = new CallRecorder();
    r.add('negotiator', audio(1000, 0.5));
    await wait(300);
    r.add('counterparty', audio(1000, 0.5));

    // Roughly 0.3s in plus a half-second final turn — not the 1s of raw audio.
    expect(r.durationSeconds).toBeGreaterThan(0.5);
    expect(r.durationSeconds).toBeLessThan(2);
  });
});
