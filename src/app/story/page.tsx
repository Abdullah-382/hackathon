import Link from 'next/link';
import { buildStory } from '@/lib/report/story';
import { Story } from '@/components/story/Story';

export const dynamic = 'force-dynamic';

const ARMED_RUN = process.env.DEMO_ARMED_RUN_ID ?? 'run_demo_audio6';
const CONTROL_RUN = process.env.DEMO_CONTROL_RUN_ID ?? 'run_demo_control';

/**
 * The long-form explanation, moved off the home route.
 *
 * It is genuinely good and it stays — but as the thing you read AFTER you have seen the
 * product work, never as the gate in front of it.
 */
export default async function StoryPage() {
  const story = await buildStory(ARMED_RUN, CONTROL_RUN).catch(() => null);

  if (!story) {
    return (
      <main className="mx-auto max-w-measure px-5 py-24">
        <Link href="/" className="cite font-sans text-xs">← back to the console</Link>
        <p className="mt-6 font-sans text-sm text-muted">No completed run is loaded.</p>
      </main>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-6xl px-5 pt-6">
        <Link href="/" className="cite font-sans text-xs">← back to the console</Link>
      </div>
      <Story story={story} />
    </>
  );
}
