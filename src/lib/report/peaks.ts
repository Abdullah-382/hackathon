/**
 * Extracts stereo peaks from a recorded call.
 *
 * Deliberately does NOT import `server-only` (same exemption as lib/config): it is a pure
 * buffer function holding no secrets, and scripts/snapshot-story.ts runs it under tsx,
 * outside the react-server condition where that package throws.
 *
 * The client used to fetch the whole multi-megabyte WAV and run `decodeAudioData` purely
 * to draw a picture. That is several seconds of a judge's attention spent downloading
 * audio they have not asked to hear yet.
 *
 * No parsing guesswork is needed because we wrote the file ourselves in recorder.ts:
 * a 44-byte canonical header, then interleaved L/R int16 little-endian at 16kHz. Left is
 * our negotiator, right is the counterparty.
 */

const HEADER_BYTES = 44;
const SAMPLE_RATE = 16_000;
const CHANNELS = 2;
const BYTES_PER_SAMPLE = 2;

export interface Peaks {
  /** Seconds. */
  dur: number;
  /** Our negotiator — drawn above the axis. */
  l: number[];
  /** The counterparty — drawn below. */
  r: number[];
}

/** 128 columns is what the hero ledger draws; more is invisible, fewer looks blocky. */
export function extractPeaks(wav: Buffer, buckets = 128): Peaks | null {
  if (wav.length <= HEADER_BYTES) return null;

  // Sanity-check our own header rather than trusting it blindly — a truncated upload
  // should produce no ledger, not a garbage one.
  if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }
  const channels = wav.readUInt16LE(22);
  const rate = wav.readUInt32LE(24);

  const body = wav.subarray(HEADER_BYTES);
  const frameBytes = channels * BYTES_PER_SAMPLE;
  const frames = Math.floor(body.length / frameBytes);
  if (frames === 0) return null;

  const per = Math.max(1, Math.floor(frames / buckets));
  // Stride within a bucket: at 16kHz a bucket can hold thousands of frames and we only
  // need its envelope, so sampling every 8th frame is visually identical and ~8x cheaper.
  const stride = Math.max(1, Math.floor(per / 256)) * 8;

  const l: number[] = [];
  const r: number[] = [];

  for (let b = 0; b < buckets; b += 1) {
    let peakL = 0;
    let peakR = 0;
    const start = b * per;
    const end = Math.min(frames, start + per);

    for (let f = start; f < end; f += stride) {
      const at = f * frameBytes;
      const left = Math.abs(body.readInt16LE(at));
      if (left > peakL) peakL = left;
      if (channels > 1) {
        const right = Math.abs(body.readInt16LE(at + BYTES_PER_SAMPLE));
        if (right > peakR) peakR = right;
      }
    }

    // Normalise and lift slightly — raw speech peaks rarely approach full scale, and an
    // honest-but-invisible waveform helps nobody.
    l.push(Math.min(1, (peakL / 32768) * 1.6));
    r.push(Math.min(1, (peakR / 32768) * 1.6));
  }

  return {
    dur: Number((frames / (rate || SAMPLE_RATE)).toFixed(2)),
    l,
    r,
  };
}

/**
 * Fetches a stored recording and reduces it to peaks.
 *
 * Returns null on any failure — a missing or unreadable recording must degrade to a
 * transcript-only view, never break the page.
 */
export async function peaksFor(audioUrl: string | null, buckets = 128): Promise<Peaks | null> {
  if (!audioUrl) return null;
  try {
    const res = await fetch(audioUrl, { cache: 'force-cache' });
    if (!res.ok) return null;
    return extractPeaks(Buffer.from(await res.arrayBuffer()), buckets);
  } catch {
    return null;
  }
}
