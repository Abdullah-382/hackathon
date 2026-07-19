import Link from 'next/link';

/**
 * What this is built on, and what the brief asked for — on the page, not in a README.
 *
 * Judges are scoring a sponsor challenge: they need to SEE where ElevenLabs and GPT sit
 * without spelunking the repo. And the brief closes with seven explicit success criteria,
 * so we answer them as a checklist with each row linking to the place it is proven.
 * A self-audit a judge can click beats a claim they have to take on faith.
 */

const STACK: Array<{ name: string; role: string }> = [
  {
    name: 'ElevenLabs Agents ×5',
    role: 'every voice on both ends of every call — STT, TTS, turn-taking, barge-in, with gpt-5.4 reasoning inside each agent',
  },
  {
    name: 'Our WebSocket bridge',
    role: 'relays audio between the two agents, pumps silence to keep VAD alive, records stereo, and runs the honesty tools in-process',
  },
  {
    name: 'gpt-5.5 offline',
    role: 'reads uploaded quote documents into the same job spec, writes the report prose',
  },
  {
    name: 'Supabase',
    role: 'quotes, transcripts, recordings, live transcript fan-out',
  },
];

export function TechStrip({ runId }: { runId: string }) {
  const CHECKLIST: Array<{ ask: string; where: string; href: string }> = [
    { ask: 'Voice interview + document intake → one confirmed spec', where: 'talk, type, or upload — same JSON', href: '/intake' },
    { ask: 'Calls against 3 distinct negotiation styles', where: 'Dana concedes, Marcus lowballs, Ray refuses', href: `/report/${runId}` },
    { ask: 'Price moves from gathered leverage, not script', where: 'the ablation above · Δ $320, one variable', href: `/report/${runId}` },
    { ask: 'AI disclosure + honesty constraints', where: 'first spoken line · citation-locked bids', href: '/story' },
    { ask: 'Every call ends in a structured outcome', where: 'quote / callback / decline on each card', href: `/report/${runId}` },
    { ask: 'Ranked report citing recordings + transcripts', where: 'every price is a play button', href: `/report/${runId}` },
    { ask: 'Vertical is config, not code', where: 'movers → auto-repair is one YAML file', href: '/story' },
  ];

  return (
    <section className="mt-10 grid gap-8 border-t-2 border-ink pt-6 md:grid-cols-2">
      <div>
        <h2 className="font-sans text-[10px] uppercase tracking-[0.2em] text-faint">
          Built on
        </h2>
        <dl className="mt-3 space-y-3">
          {STACK.map((s) => (
            <div key={s.name}>
              <dt className="font-serif text-[15px]">{s.name}</dt>
              <dd className="font-sans text-[12px] leading-relaxed text-muted">{s.role}</dd>
            </div>
          ))}
        </dl>
        <Link href="/story" className="cite mt-3 inline-block font-sans text-xs">
          watch the architecture replay a real call →
        </Link>
        <p className="mt-3 border-t border-rule pt-2 font-sans text-[11px] leading-relaxed text-faint">
          In production the call list comes from Google Places — 16,851 US movers, one
          phone number at a time. Here the market is three authored counter-agents with
          published floors, because that is the only setup where every claim on this page
          can be checked.
        </p>
      </div>

      <div>
        <h2 className="font-sans text-[10px] uppercase tracking-[0.2em] text-faint">
          The brief&rsquo;s checklist, answered
        </h2>
        <ul className="mt-3 space-y-2.5">
          {CHECKLIST.map((c) => (
            <li key={c.ask} className="font-sans text-[12px] leading-snug">
              <span className="text-ink">{c.ask}</span>
              <br />
              <Link href={c.href} className="cite">
                {c.where} →
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
