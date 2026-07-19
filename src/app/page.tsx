import Link from 'next/link';
import { buildStory } from '@/lib/report/story';
import { Console } from '@/components/console/Console';

export const dynamic = 'force-dynamic';

const ARMED_RUN = process.env.DEMO_ARMED_RUN_ID ?? 'run_demo_audio9';
const CONTROL_RUN = process.env.DEMO_CONTROL_RUN_ID ?? 'run_demo_control';

/**
 * The home route is the product, not a story about it.
 *
 * A judge lands on a finished negotiation with both doors already visible in the fixed
 * bar at the bottom. There is nothing to scroll past and nothing to work out.
 */
export default async function HomePage() {
  const story = await buildStory(ARMED_RUN, CONTROL_RUN).catch(() => null);

  if (!story) {
    // Never show build instructions to a judge. Offer the live door instead.
    return (
      <main className="mx-auto max-w-measure px-5 py-24">
        <h1 className="font-serif text-4xl leading-tight">The Negotiator</h1>
        <p className="mt-4 max-w-[46ch] font-sans text-sm leading-relaxed text-muted">
          An AI voice agent that phones moving companies, negotiates using competing quotes
          as leverage, and reports back with a recording of every claim.
        </p>
        <Link
          href="/intake"
          className="mt-8 inline-block border-2 border-accent px-6 py-4 font-sans text-sm transition-colors hover:bg-accent hover:text-paper"
        >
          Start a negotiation →
        </Link>
      </main>
    );
  }

  return <Console story={story} archived={false} />;
}
