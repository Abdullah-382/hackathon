'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePcmPlayer, type PcmSide } from './usePcmPlayer';

/**
 * Replays a recorded tape through the live playback engine.
 *
 * The tape is the exact frame sequence a live listener heard, with per-frame timestamps.
 * Frames are dispatched at their original wall-clock offsets into the same scheduler the
 * live listen-in uses — so archived playback IS the live experience, chewing-free, and
 * `time` stays aligned with transcript timestamps so captions, the tag and the ledger
 * all track correctly.
 */

interface TapeFrame {
  side: PcmSide;
  audio: string;
  at_s: number;
}

export function useTapePlayer(tapeUrl: string | null) {
  const player = usePcmPlayer();
  const [frames, setFrames] = useState<TapeFrame[] | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [time, setTime] = useState(0);

  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const anchor = useRef<{ wall: number; tape: number }>({ wall: 0, tape: 0 });
  const raf = useRef(0);
  const duration = frames?.length ? frames[frames.length - 1].at_s + 1.5 : 0;

  // Fetch lazily on first play, not on mount — the tape is megabytes.
  const load = useCallback(async (): Promise<TapeFrame[] | null> => {
    if (frames) return frames;
    if (!tapeUrl) return null;
    try {
      const res = await fetch(tapeUrl, { cache: 'force-cache' });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { frames: TapeFrame[] };
      if (!Array.isArray(json.frames) || json.frames.length === 0) throw new Error('empty');
      setFrames(json.frames);
      setReady(true);
      return json.frames;
    } catch {
      setFailed(true);
      return null;
    }
  }, [frames, tapeUrl]);

  const clearTimers = useCallback(() => {
    for (const t of timers.current) clearTimeout(t);
    timers.current = [];
    cancelAnimationFrame(raf.current);
  }, []);

  const stopAt = useCallback(
    (tapeTime: number) => {
      clearTimers();
      player.flush();
      setPlaying(false);
      setTime(tapeTime);
    },
    [clearTimers, player],
  );

  /** Schedules every frame from `from` seconds onward at its original offset. */
  const startFrom = useCallback(
    (all: TapeFrame[], from: number) => {
      clearTimers();
      player.flush();

      anchor.current = { wall: performance.now(), tape: from };

      for (const f of all) {
        if (f.at_s < from - 0.05) continue;
        const delay = Math.max(0, (f.at_s - from) * 1000);
        timers.current.push(setTimeout(() => player.feed(f.side, f.audio), delay));
      }

      const end = all[all.length - 1].at_s + 1.5;
      timers.current.push(
        setTimeout(() => stopAt(end), Math.max(0, (end - from) * 1000) + 200),
      );

      const tick = () => {
        const t = anchor.current.tape + (performance.now() - anchor.current.wall) / 1000;
        setTime(Math.min(t, end));
        raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
      setPlaying(true);
    },
    [clearTimers, player, stopAt],
  );

  /** All controls run inside the click gesture so the AudioContext unlocks. */
  const play = useCallback(async () => {
    if (!player.ensureContext()) {
      setFailed(true);
      return;
    }
    const all = await load();
    if (!all) return;
    const from = time >= duration - 0.5 ? 0 : time;
    startFrom(all, from);
  }, [player, load, time, duration, startFrom]);

  const pause = useCallback(() => stopAt(time), [stopAt, time]);

  const seek = useCallback(
    async (to: number) => {
      if (!player.ensureContext()) return;
      const all = await load();
      if (!all) return;
      startFrom(all, Math.max(0, to));
    },
    [player, load, startFrom],
  );

  const setMuted = useCallback(
    (m: boolean) => {
      setMutedState(m);
      player.setMuted(m);
    },
    [player],
  );

  useEffect(() => {
    return () => {
      clearTimers();
      player.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    available: Boolean(tapeUrl) && !failed,
    ready,
    failed,
    playing,
    time,
    duration,
    speaker: player.speaker,
    muted,
    play,
    pause,
    seek,
    setMuted,
  };
}
