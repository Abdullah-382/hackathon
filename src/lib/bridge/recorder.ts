/**
 * Writes a stereo WAV of a negotiation: negotiator LEFT, counterparty RIGHT.
 *
 * Why build it here rather than pull ElevenLabs' own recordings: each leg records from
 * ITS OWN microphone position, so you get two mixed recordings of the same conversation
 * from opposite sides — confusing to present, and neither lets you isolate a speaker.
 * The bridge sees both streams, so each gets its own channel.
 *
 * ── The hard part: generated audio is not heard audio ────────────────────────
 *
 * Two facts make naive recording wrong, and both were found by listening to the output
 * rather than by reasoning about it:
 *
 *  1. TTS is generated far FASTER than real time. A turn arrives as a burst — roughly
 *     eight seconds of speech delivered in one. Concatenating chunks therefore produces
 *     far more audio than the call contained.
 *  2. Interrupted turns are generated IN FULL. When the other agent barges in, ElevenLabs
 *     has usually already sent the whole turn. That audio was never heard by anyone.
 *
 * Together those inflated a 55-second call into a 132-second file.
 *
 * So the wall clock is the authority, not the byte count. Each turn is captured as a
 * segment stamped with when it began, then laid onto a timeline at that offset and
 * TRUNCATED at the moment the next turn started. What you hear is what was actually
 * exchanged, which is the only version worth citing as evidence.
 */

const SAMPLE_RATE = 16_000;
const BYTES_PER_SAMPLE = 2; // pcm_s16le
const CHANNELS = 2;
const BYTES_PER_SECOND = SAMPLE_RATE * BYTES_PER_SAMPLE;

/** A pause this long in a side's chunk arrivals means its previous turn ended. */
const TURN_GAP_MS = 400;

type Side = 'negotiator' | 'counterparty';

interface Segment {
  side: Side;
  startMs: number;
  chunks: Buffer[];
  bytes: number;
  /** Set when this turn was audibly cut off (a real barge-in), in ms from call start. */
  capMs: number | null;
}

export class CallRecorder {
  private readonly segments: Segment[] = [];
  private readonly open: Partial<Record<Side, Segment>> = {};
  private readonly lastChunkAt: Record<Side, number> = { negotiator: 0, counterparty: 0 };
  private readonly startedAt = Date.now();

  add(side: Side, base64: string): void {
    const chunk = Buffer.from(base64, 'base64');
    if (chunk.length === 0) return;

    const now = Date.now();
    const idle = this.lastChunkAt[side] !== 0 && now - this.lastChunkAt[side] > TURN_GAP_MS;

    let seg = this.open[side];
    if (!seg || idle) {
      seg = { side, startMs: now - this.startedAt, chunks: [], bytes: 0, capMs: null };
      this.open[side] = seg;
      this.segments.push(seg);
    }

    seg.chunks.push(chunk);
    seg.bytes += chunk.length;
    this.lastChunkAt[side] = now;
  }

  /**
   * Closes the current turn for a side, marking WHERE it was cut.
   *
   * Called on a real interruption event. The cap is what lets playback reflect the
   * barge-in without guessing: the turn plays to the moment it was actually cut plus a
   * small grace, instead of being chopped by heuristics.
   */
  endTurn(side: Side): void {
    const seg = this.open[side];
    if (seg) seg.capMs = Date.now() - this.startedAt;
    delete this.open[side];
    this.lastChunkAt[side] = 0;
  }

  get isEmpty(): boolean {
    return this.segments.length === 0;
  }

  /** Wall-clock length of the call, which is what the file should be. */
  get durationSeconds(): number {
    if (this.segments.length === 0) return 0;
    const last = this.segments[this.segments.length - 1];
    const endMs = last.startMs + (last.bytes / BYTES_PER_SECOND) * 1000;
    return Number((endMs / 1000).toFixed(1));
  }

  toWav(): Buffer {
    if (this.segments.length === 0) return Buffer.concat([wavHeader(0)]);

    const ordered = [...this.segments].sort((a, b) => a.startMs - b.startMs);

    /**
     * How long may a turn play?
     *
     * An earlier version truncated every turn the moment the OTHER side began speaking —
     * which chopped words mid-syllable at every handover and made perfectly good TTS
     * sound broken. That cut was never necessary: the two speakers live on separate
     * stereo channels, so cross-talk cannot collide. A turn is limited only by
     *   (a) the next turn on ITS OWN channel — one channel cannot carry two audios, and
     *   (b) a real barge-in, capped at the moment it actually happened plus grace.
     */
    const placed = ordered.map((seg, i) => {
      const nextSameSide = ordered.slice(i + 1).find((s) => s.side === seg.side);
      const audioMs = (seg.bytes / BYTES_PER_SECOND) * 1000;

      const limits = [audioMs];
      if (nextSameSide) limits.push(nextSameSide.startMs - seg.startMs - 30);
      if (seg.capMs !== null) limits.push(seg.capMs - seg.startMs + 450);

      const playMs = Math.max(0, Math.min(...limits));
      return {
        side: seg.side,
        startByte: alignEven(Math.floor((seg.startMs / 1000) * BYTES_PER_SECOND)),
        audio: Buffer.concat(seg.chunks).subarray(
          0,
          alignEven(Math.floor((playMs / 1000) * BYTES_PER_SECOND)),
        ),
      };
    });

    const totalBytes = placed.reduce((max, p) => Math.max(max, p.startByte + p.audio.length), 0);
    const mono: Record<Side, Buffer> = {
      negotiator: Buffer.alloc(totalBytes),
      counterparty: Buffer.alloc(totalBytes),
    };
    for (const p of placed) p.audio.copy(mono[p.side], p.startByte);

    const samples = totalBytes / BYTES_PER_SAMPLE;
    const data = Buffer.alloc(samples * BYTES_PER_SAMPLE * CHANNELS);
    for (let i = 0; i < samples; i += 1) {
      const at = i * BYTES_PER_SAMPLE;
      data.writeInt16LE(mono.negotiator.readInt16LE(at), i * 4);
      data.writeInt16LE(mono.counterparty.readInt16LE(at), i * 4 + 2);
    }

    return Buffer.concat([wavHeader(data.length), data]);
  }
}

/** Sample frames are 2 bytes; an odd offset shifts every later sample into noise. */
function alignEven(n: number): number {
  return n % 2 === 0 ? n : n - 1;
}

function wavHeader(dataBytes: number): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = SAMPLE_RATE * CHANNELS * BYTES_PER_SAMPLE;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(CHANNELS, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(CHANNELS * BYTES_PER_SAMPLE, 32);
  header.writeUInt16LE(8 * BYTES_PER_SAMPLE, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);
  return header;
}

/**
 * Uploads the TAPE — the exact frame sequence a live listener heard, with per-frame
 * timestamps.
 *
 * This exists because reconstructing a WAV timeline from segments is heuristic, and the
 * heuristics are audible: Paul described the archived playback as chewing and skipping
 * words while the live listen-in sounded right. The tape replays through the same
 * scheduling engine as the live stream, so archived playback IS the live experience.
 * The WAV remains as the downloadable evidence artifact.
 */
export async function uploadTape(
  runId: string,
  companyId: string,
  frames: Array<{ side: string; audio: string; at_s: number }>,
): Promise<string | null> {
  try {
    const { db } = await import('@/lib/quotes/store');
    const path = `${runId}/${companyId}.tape.json`;
    const body = JSON.stringify({ v: 1, rate: 16000, frames });

    const { error } = await db()
      .storage.from('recordings')
      .upload(path, Buffer.from(body), { contentType: 'application/json', upsert: true });
    if (error) {
      console.error(`[recorder] tape upload failed for ${path}:`, error.message);
      return null;
    }
    return db().storage.from('recordings').getPublicUrl(path).data.publicUrl;
  } catch (err) {
    console.error('[recorder] tape upload threw:', err);
    return null;
  }
}

/**
 * Uploads to the public `recordings` bucket and returns the playable URL.
 *
 * Never throws: a failed upload must not fail a negotiation that otherwise succeeded. The
 * quote simply carries a null audio_url and the report cites transcripts instead.
 */
export async function uploadRecording(
  runId: string,
  companyId: string,
  wav: Buffer,
): Promise<string | null> {
  try {
    const { db } = await import('@/lib/quotes/store');
    const path = `${runId}/${companyId}.wav`;

    const { error } = await db()
      .storage.from('recordings')
      .upload(path, wav, { contentType: 'audio/wav', upsert: true });

    if (error) {
      console.error(`[recorder] upload failed for ${path}:`, error.message);
      return null;
    }
    return db().storage.from('recordings').getPublicUrl(path).data.publicUrl;
  } catch (err) {
    console.error('[recorder] upload threw:', err);
    return null;
  }
}
