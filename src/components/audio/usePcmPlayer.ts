'use client';

import { useCallback, useRef, useState } from 'react';

/**
 * The one PCM playback engine.
 *
 * This is the scheduling core that made the LIVE listen-in sound right: each chunk is
 * queued at the exact moment the previous one ends, panned by speaker, no timeline
 * reconstruction, no gap-guessing. The archived-WAV path rebuilt the timeline with
 * heuristics instead — and that rebuilding was the chewing and skipping Paul heard.
 * Both live SSE playback and tape replay now feed this same engine, so an archived call
 * sounds exactly like it did live.
 */

const SAMPLE_RATE = 16_000;
const LEAD_S = 0.15;

export type PcmSide = 'negotiator' | 'counterparty';

export function usePcmPlayer() {
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const cursorRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const [speaker, setSpeaker] = useState<PcmSide | null>(null);
  const quietTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Must be called inside a user gesture — iOS unlocks audio only there. */
  const ensureContext = useCallback((): AudioContext | null => {
    if (ctxRef.current) return ctxRef.current;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor({ sampleRate: SAMPLE_RATE });
    void ctx.resume();
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    ctxRef.current = ctx;
    gainRef.current = gain;
    cursorRef.current = ctx.currentTime + LEAD_S;
    return ctx;
  }, []);

  const feed = useCallback((side: PcmSide, base64: string) => {
    const ctx = ctxRef.current;
    const gain = gainRef.current;
    if (!ctx || !gain) return;

    const bin = atob(base64);
    const samples = bin.length >> 1;
    if (samples === 0) return;

    const buffer = ctx.createBuffer(1, samples, SAMPLE_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples; i += 1) {
      let v = (bin.charCodeAt(i * 2 + 1) << 8) | bin.charCodeAt(i * 2);
      if (v >= 0x8000) v -= 0x10000;
      channel[i] = v / 32768;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    // Keep the two voices spatially distinct, matching the stereo evidence WAV.
    const pan = ctx.createStereoPanner?.();
    if (pan) {
      pan.pan.value = side === 'negotiator' ? -0.35 : 0.35;
      src.connect(pan);
      pan.connect(gain);
    } else {
      src.connect(gain);
    }

    const now = ctx.currentTime;
    if (cursorRef.current < now) cursorRef.current = now + 0.02;
    src.start(cursorRef.current);
    cursorRef.current += buffer.duration;

    sourcesRef.current.add(src);
    src.onended = () => sourcesRef.current.delete(src);

    setSpeaker(side);
    if (quietTimer.current) clearTimeout(quietTimer.current);
    quietTimer.current = setTimeout(() => setSpeaker(null), 700);
  }, []);

  /** Cuts everything queued — used by pause and seek. */
  const flush = useCallback(() => {
    for (const s of sourcesRef.current) {
      try {
        s.stop();
      } catch {
        // already stopped
      }
    }
    sourcesRef.current.clear();
    const ctx = ctxRef.current;
    if (ctx) cursorRef.current = ctx.currentTime + LEAD_S;
    setSpeaker(null);
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    const gain = gainRef.current;
    const ctx = ctxRef.current;
    if (gain && ctx) gain.gain.setValueAtTime(muted ? 0 : 1, ctx.currentTime);
  }, []);

  const destroy = useCallback(() => {
    flush();
    void ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
    gainRef.current = null;
  }, [flush]);

  return { ensureContext, feed, flush, setMuted, destroy, speaker };
}
