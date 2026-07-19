'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Plays the negotiation as it happens.
 *
 * Frames arrive over SSE as base64 pcm_16000 and are scheduled back to back on a Web
 * Audio timeline. Scheduling matters: naively calling `start()` on each buffer as it
 * arrives produces clicks and drift, because network jitter is far less regular than
 * 16kHz. We keep a running cursor and queue each chunk at the exact moment the previous
 * one ends.
 *
 * Nothing is created until `start()` is called from a user gesture — no AudioContext, no
 * fetch — so this never trips an autoplay policy.
 */

const SAMPLE_RATE = 16_000;
/** Small lead so jitter has somewhere to absorb without gapping the audio. */
const LEAD_S = 0.18;

export type LiveSpeaker = 'negotiator' | 'counterparty' | null;

export function useLiveAudio(runId: string | null) {
  const [listening, setListening] = useState(false);
  const [speaker, setSpeaker] = useState<LiveSpeaker>(null);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const cursorRef = useRef(0);
  const esRef = useRef<EventSource | null>(null);
  const quietTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    esRef.current?.close();
    esRef.current = null;
    if (quietTimer.current) clearTimeout(quietTimer.current);
    void ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
    cursorRef.current = 0;
    setListening(false);
    setSpeaker(null);
    setLevel(0);
  }, []);

  const start = useCallback(() => {
    if (!runId || esRef.current) return;
    setError(null);

    // Constructed inside the click handler, before any await — iOS Safari only unlocks
    // audio during a real gesture.
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      setError('This browser cannot play live audio. The transcript still updates.');
      return;
    }
    const ctx = new Ctor({ sampleRate: SAMPLE_RATE });
    void ctx.resume();
    ctxRef.current = ctx;
    cursorRef.current = ctx.currentTime + LEAD_S;

    const es = new EventSource(`/api/run/${runId}/live`);
    esRef.current = es;
    setListening(true);

    es.addEventListener('audio', (evt) => {
      const audioCtx = ctxRef.current;
      if (!audioCtx) return;

      try {
        const frame = JSON.parse((evt as MessageEvent).data) as {
          side: 'negotiator' | 'counterparty';
          audio: string;
        };

        const bin = atob(frame.audio);
        const samples = bin.length >> 1;
        if (samples === 0) return;

        const buffer = audioCtx.createBuffer(1, samples, SAMPLE_RATE);
        const channel = buffer.getChannelData(0);

        let peak = 0;
        for (let i = 0; i < samples; i += 1) {
          // pcm_s16le, little-endian
          const lo = bin.charCodeAt(i * 2);
          const hi = bin.charCodeAt(i * 2 + 1);
          let v = (hi << 8) | lo;
          if (v >= 0x8000) v -= 0x10000;
          const f = v / 32768;
          channel[i] = f;
          const a = Math.abs(f);
          if (a > peak) peak = a;
        }

        const src = audioCtx.createBufferSource();
        src.buffer = buffer;

        // Keep the stereo separation the recording has: our agent slightly left, the
        // company slightly right, so two voices are distinguishable by ear.
        const pan = audioCtx.createStereoPanner?.();
        if (pan) {
          pan.pan.value = frame.side === 'negotiator' ? -0.35 : 0.35;
          src.connect(pan);
          pan.connect(audioCtx.destination);
        } else {
          src.connect(audioCtx.destination);
        }

        const now = audioCtx.currentTime;
        // If the stream stalled, resync rather than piling up a growing delay.
        if (cursorRef.current < now) cursorRef.current = now + 0.02;
        src.start(cursorRef.current);
        cursorRef.current += buffer.duration;

        setSpeaker(frame.side);
        setLevel(Math.min(1, peak * 1.8));

        if (quietTimer.current) clearTimeout(quietTimer.current);
        quietTimer.current = setTimeout(() => {
          setSpeaker(null);
          setLevel(0);
        }, 700);
      } catch {
        // A malformed frame is not worth killing playback over.
      }
    });

    es.onerror = () => {
      // EventSource retries on its own; only surface it if we never connected.
      if (!ctxRef.current) setError('Lost the live audio feed. The transcript still updates.');
    };
  }, [runId]);

  useEffect(() => stop, [stop]);

  return { listening, speaker, level, error, start, stop };
}
