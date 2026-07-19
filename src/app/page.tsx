import Link from 'next/link';
import { buildStory } from '@/lib/report/story';
import { Story } from '@/components/story/Story';

export const dynamic = 'force-dynamic';

/** The armed run also carries stereo recordings, so citations play rather than just quote. */
const ARMED_RUN = process.env.DEMO_ARMED_RUN_ID ?? 'run_demo_audio3';
const CONTROL_RUN = process.env.DEMO_CONTROL_RUN_ID ?? 'run_demo_control';

export default async function LandingPage() {
  const story = await buildStory(ARMED_RUN, CONTROL_RUN).catch(() => null);

  if (!story) {
    return (
      <main className="mx-auto max-w-measure px-5 py-24">
        <h1 className="font-serif text-4xl leading-tight">The Negotiator</h1>
        <p className="mt-4 font-sans text-sm leading-relaxed text-muted">
          No completed negotiation is loaded yet. Run{' '}
          <code className="font-mono text-xs">npx tsx scripts/run-negotiation.ts</code> to
          populate this page with real data, or{' '}
          <code className="font-mono text-xs">--stub</code> to do it without spending
          credits.
        </p>
        <Link href="/intake" className="cite mt-6 inline-block font-sans text-sm">
          Or start your own interview →
        </Link>
      </main>
    );
  }

  return <Story story={story} />;
}
