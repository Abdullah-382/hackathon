'use client';

import { useEffect, useState } from 'react';
import { AgentPortrait, castFor } from '@/components/characters';
import type { StoryCall, StoryTurn } from '@/lib/report/story';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * The call as theater.
 *
 * Two characters face each other. Whoever is speaking is lit and their mouth moves; the
 * line being spoken sits between them as a speech bubble. This is the yard-sale lesson
 * applied without sidelining the product: the characters ARE the playback interface,
 * not a story you must scroll through to reach it.
 *
 * When nothing is playing, the centre is one enormous, unmistakable play button —
 * the answer to "I didn't know ▶ was clickable".
 */
export function Stage({
  call,
  currentTime,
  playing,
  onPlay,
}: {
  call: StoryCall;
  currentTime: number;
  playing: boolean;
  onPlay: () => void;
}) {
  const member = castFor(call.companyId);

  // Mouth animation clock — two frames alternating while someone is talking.
  const [frame, setFrame] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  useEffect(() => {
    if (!playing || reduced) return;
    const t = setInterval(() => setFrame((f) => !f), 170);
    return () => clearInterval(t);
  }, [playing, reduced]);

  // Whose turn is it at the playhead?
  const activeTurn: StoryTurn | null = call.turns.reduce<StoryTurn | null>(
    (best, t) => (t.at_s <= currentTime + 0.35 ? t : best),
    null,
  );
  const speaker = playing ? (activeTurn?.speaker ?? null) : null;

  const agentTalking = speaker === 'negotiator';
  const counterpartyTalking = speaker === 'counterparty';

  return (
    <div className="border border-rule bg-surface/60 px-4 py-5 sm:px-6">
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-6">
        {/* our agent, stage left */}
        <div className="w-[78px] text-center sm:w-[110px]">
          <AgentPortrait talking={agentTalking} frame={frame} dimmed={playing && !agentTalking} />
          <p className="mt-1 font-sans text-[10px] uppercase tracking-[0.14em] text-faint">
            your negotiator
          </p>
        </div>

        {/* the centre: a huge play button when idle, the live line when playing */}
        <div className="relative min-h-[120px] self-stretch">
          {!playing ? (
            <div className="flex h-full flex-col items-center justify-center">
              <button
                type="button"
                onClick={onPlay}
                className="w-full max-w-[300px] border-2 border-accent bg-accent px-5 py-4 text-center font-sans text-paper transition-opacity hover:opacity-90"
              >
                <span className="block text-base">
                  ▶ {call.audioUrl ? 'Hear this call' : 'Replay this call'}
                </span>
                <span className="mt-0.5 block text-[11px] opacity-85">
                  {call.peaks ? `${Math.round(call.peaks.dur)} seconds` : 'transcript replay'} ·
                  the price drop is marked
                </span>
              </button>
              {call.keyMoment && (
                <p className="mt-3 max-w-[36ch] text-center font-serif text-sm italic leading-relaxed text-muted">
                  “{call.keyMoment.text.length > 90 ? `${call.keyMoment.text.slice(0, 90)}…` : call.keyMoment.text}”
                </p>
              )}
            </div>
          ) : (
            <div className="flex h-full flex-col justify-center">
              <div
                className={`relative border bg-paper px-4 py-3 ${
                  counterpartyTalking ? 'border-accent' : 'border-ink'
                }`}
              >
                {/* the arrow tracks whoever is speaking */}
                <span
                  className={`absolute top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-b border-l bg-paper transition-all duration-300 ${
                    counterpartyTalking
                      ? '-right-[7px] rotate-[225deg] border-accent'
                      : '-left-[7px] border-ink'
                  }`}
                />
                <p className="font-serif text-[15px] italic leading-relaxed sm:text-[17px]">
                  {activeTurn ? activeTurn.text : '…'}
                </p>
              </div>
              <p className="mt-2 text-center font-mono text-[10px] uppercase tracking-wider text-faint">
                {activeTurn
                  ? `${clock(activeTurn.at_s)} · ${
                      activeTurn.speaker === 'negotiator'
                        ? 'your negotiator'
                        : member
                          ? member.person
                          : call.companyName
                    }`
                  : clock(currentTime)}
              </p>
            </div>
          )}
        </div>

        {/* the counterparty, stage right */}
        <div className="w-[78px] text-center sm:w-[110px]">
          {member ? (
            <member.Component
              talking={counterpartyTalking}
              frame={frame}
              dimmed={playing && !counterpartyTalking}
            />
          ) : null}
          <p className="mt-1 font-sans text-[10px] uppercase tracking-[0.14em] text-faint">
            {member ? member.person : call.companyName}
          </p>
        </div>
      </div>

      {/* the honesty caption doubles as the character introduction */}
      <p className="mt-4 border-t border-rule pt-2 text-center font-sans text-[10px] leading-relaxed text-faint">
        {member ? `${member.person} is the persona we wrote for ${call.companyName}'s agent` : call.companyName}
        {' · '}both voices are AI · this is the real recording of their call
      </p>
    </div>
  );
}
