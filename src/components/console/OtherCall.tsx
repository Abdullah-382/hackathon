import Link from 'next/link';
import { PortraitFor, castFor } from '@/components/characters';
import type { StoryCall } from '@/lib/report/story';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/**
 * A sidebar card for a call that is not on stage: the character, their number, and what
 * they did under pressure. Ray's crossed-arms refusal and Marcus's struck headline are
 * the two personalities of this market, visible at a glance.
 */
export function OtherCall({ call, runId }: { call: StoryCall; runId: string }) {
  const member = castFor(call.companyId);
  const flagged = call.flags.length > 0;
  const hiddenFees = call.fees.reduce((s, f) => s + f.amount, 0);

  return (
    <div className="flex gap-3 border border-rule p-3">
      <div className="w-[52px] shrink-0">
        <PortraitFor companyId={call.companyId} />
      </div>
      <div className="min-w-0">
        <p className="font-serif text-[15px] leading-tight">
          {member?.person ? `${member.person} · ` : ''}
          {call.companyName}
        </p>

        <p className="mt-1 font-mono text-[12px] tnum">
          {flagged && call.opening !== null ? (
            <>
              <span className="text-faint line-through decoration-accent">
                {money(call.opening)}
              </span>
              {call.allIn !== null && <span className="ml-2">{money(call.allIn)} all-in</span>}
            </>
          ) : (
            call.allIn !== null && <span>{money(call.allIn)}</span>
          )}
        </p>

        <p className="mt-1 font-sans text-[11px] leading-relaxed text-muted">
          {call.conceded ? (
            <>moved under pressure</>
          ) : (
            <>
              <span className="text-accent">✕ held firm</span> — the call we lost, kept in
            </>
          )}
          {flagged && hiddenFees > 0 && (
            <>
              {' · '}
              <span className="text-accent">+{money(hiddenFees)} not volunteered</span>
            </>
          )}
        </p>

        <Link href={`/report/${runId}`} className="cite mt-1 inline-block font-sans text-[10px]">
          the receipt →
        </Link>
      </div>
    </div>
  );
}
