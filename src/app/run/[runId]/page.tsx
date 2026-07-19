import Link from 'next/link';
import { getRun } from '@/lib/quotes/store';
import { FloorLayout } from './FloorLayout';

export const dynamic = 'force-dynamic';

export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const run = await getRun(runId).catch(() => null);

  return (
    <main className="mx-auto max-w-4xl px-5 pb-20 pt-10">
      <Link href="/" className="cite font-sans text-xs">
        ← back
      </Link>
      <div className="mt-6">
        <FloorLayout runId={runId} initialRun={run} />
      </div>
    </main>
  );
}
