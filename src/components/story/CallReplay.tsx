'use client';

import { useEffect, useRef, useState } from 'react';
import type { StoryCall } from '@/lib/report/story';
import { PortraitFor, castFor } from '@/components/characters';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/**
 * Act 3 — one real call, replayed as you scroll.
 *
 * The transcript is not decoration and it is not written by us: these are the actual turns
 * the two agents exchanged, at the timestamps they exchanged them. The running total
 * ticks as fees surface, so a reader watches the "cheap" quote become expensive in front
 * of them.
 */
export function CallReplay({ call, active }: { call: StoryCall; active: number }) {
  const scroller = useRef<HTMLDivElement>(null);

  // Reveal turns progressively: each step exposes more of the call.
  const perStep = Math.max(2, Math.ceil(call.turns.length / 4));
  const shown = Math.min(call.turns.length, (active + 1) * perStep);
  const turns = call.turns.slice(0, shown);
  const lastAt = turns.length ? turns[turns.length - 1].at_s : 0;

  // Fees only count once they have actually been disclosed at this point in the call.
  const disclosed = call.fees.filter((f) => f.at_s <= lastAt);
  const feeTotal = disclosed.reduce((s, f) => s + f.amount, 0);

  const movementSoFar = call.movements.filter((m) => m.at_s <= lastAt);
  const current =
    movementSoFar.length > 0
      ? movementSoFar[movementSoFar.length - 1].to
      : (call.opening ?? 0);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [shown]);

  const moved = movementSoFar.some((m) => m.to < m.from);

  return (
    <div className="border border-rule bg-surface">
      <header className="flex items-center justify-between border-b border-rule px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="w-[44px] shrink-0">
            <PortraitFor companyId={call.companyId} />
          </div>
          <div>
            <p className="font-serif text-lg leading-tight">
              {castFor(call.companyId)?.person ? `${castFor(call.companyId)!.person} · ` : ''}
              {call.companyName}
            </p>
            <p className="font-sans text-[10px] uppercase tracking-[0.14em] text-faint">
              simulated counterparty · {call.persona}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-sans text-[10px] uppercase tracking-wider text-faint">
            {disclosed.length > 0 ? 'all-in so far' : 'quoted'}
          </p>
          <p
            className={`font-serif text-3xl tnum ${moved ? 'text-accent' : 'text-ink'}`}
            style={{ transition: 'color 400ms' }}
          >
            {money(current + feeTotal)}
          </p>
        </div>
      </header>

      <div ref={scroller} className="max-h-[280px] space-y-3 overflow-y-auto px-4 py-4">
        {turns.map((t, i) => (
          <p key={i} className="font-sans text-[13px] leading-relaxed">
            <span className="text-[10px] uppercase tracking-wider text-faint">
              {t.speaker === 'negotiator' ? 'our agent' : call.companyName} · {clock(t.at_s)}
            </span>
            <br />
            <span className={t.speaker === 'negotiator' ? 'text-ink' : 'text-muted'}>
              {t.text}
            </span>
          </p>
        ))}
      </div>

      {disclosed.length > 0 && (
        <div className="border-t border-rule px-4 py-3">
          <p className="font-sans text-[10px] uppercase tracking-wider text-faint">
            charges uncovered by asking
          </p>
          <ul className="mt-1">
            {disclosed.map((f) => (
              <li
                key={f.name}
                className="flex justify-between font-sans text-xs text-muted"
                style={{ animation: 'wash 400ms ease-out' }}
              >
                <span>
                  {f.name}
                  {!f.volunteered && (
                    <span className="ml-1 text-accent">· only after being asked</span>
                  )}
                </span>
                <span className="tnum">{money(f.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {moved && (
        <div className="border-t-2 border-accent px-4 py-3">
          {movementSoFar
            .filter((m) => m.to < m.from)
            .map((m, i) => (
              <p key={i} className="font-sans text-xs leading-relaxed">
                <span className="tnum text-faint line-through decoration-accent">
                  {money(m.from)}
                </span>{' '}
                → <span className="tnum text-accent">{money(m.to)}</span> at {clock(m.at_s)} ·{' '}
                <code className="font-mono text-[11px]">{m.trigger}</code>
              </p>
            ))}
        </div>
      )}
    </div>
  );
}

/** Plays the exact second a price moved, on demand. Nothing loads until clicked. */
export function MomentButton({ call }: { call: StoryCall }) {
  const [open, setOpen] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const el = audio.current;
    if (!open || !el || !call.audioUrl || !call.keyMoment) return;

    const start = Math.max(0, call.keyMoment.at_s - 1.5);
    let citation = true;
    const release = () => {
      citation = false;
    };
    const onLoaded = () => {
      el.currentTime = start;
      void el.play().catch(() => undefined);
    };
    const onTime = () => {
      if (citation && call.keyMoment && el.currentTime >= call.keyMoment.at_s + 4) {
        el.pause();
        citation = false;
      }
    };

    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('seeking', release);
    el.src = call.audioUrl;
    el.load();

    return () => {
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('seeking', release);
      el.pause();
    };
  }, [open, call]);

  if (!call.keyMoment) return null;

  return (
    <div className="mt-5">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="border-2 border-accent px-5 py-3 font-sans text-sm transition-colors hover:bg-accent hover:text-paper"
        >
          ▶ Hear this moment ({clock(call.keyMoment.at_s)})
        </button>
      ) : (
        <div className="border-l-2 border-accent pl-4">
          <blockquote className="font-serif text-base italic leading-relaxed">
            “{call.keyMoment.text}”
          </blockquote>
          {call.audioUrl ? (
            <>
              <audio ref={audio} controls className="mt-2 w-full" />
              <p className="mt-1 font-sans text-[10px] text-faint">
                Our agent on the left channel, {call.companyName} on the right. Press play to
                hear the rest of the call.
              </p>
            </>
          ) : (
            <p className="mt-1 font-sans text-[10px] text-faint">
              No recording for this call — the transcript is the citation.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
