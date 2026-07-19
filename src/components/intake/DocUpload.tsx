'use client';

import { useRef, useState } from 'react';

/**
 * The second door into the same job spec.
 *
 * Sits BESIDE the conversation, not behind a tab, because the point a judge needs to see
 * is that two completely different inputs converge on one identical artifact. The spec
 * card is shared — whatever this extracts lands in the same fields the interview fills,
 * tinted by provenance.
 *
 * Vision on a phone photo takes 5-15s, so this shows an indeterminate scan state rather
 * than a fake progress bar counting up to a number it cannot know.
 */
export function DocUpload({
  onParsed,
  vertical = 'movers',
}: {
  onParsed: (patch: Record<string, unknown>, summary: string, warnings: string[]) => void;
  vertical?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'idle' | 'reading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [found, setFound] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);

  async function handle(file: File) {
    setState('reading');
    setMessage(null);
    setFound([]);
    setFileName(file.name);

    try {
      const body = new FormData();
      body.append('file', file);
      body.append('vertical', vertical);

      const res = await fetch('/api/doc/parse', { method: 'POST', body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Could not read that document.');

      setFound(json.found ?? []);
      setMessage(json.summary ?? null);
      setState('done');
      onParsed(json.patch ?? {}, json.summary ?? '', json.warnings ?? []);
    } catch (e) {
      setState('error');
      setMessage(e instanceof Error ? e.message : 'Could not read that document.');
    }
  }

  return (
    <div className="border border-dashed border-rule bg-surface/50 p-4">
      <h3 className="font-sans text-[10px] uppercase tracking-[0.16em] text-faint">
        Or: a quote you already have
      </h3>

      <p className="mt-2 font-sans text-xs leading-relaxed text-muted">
        Photograph an existing estimate and it fills the same spec — the interview and the
        document are two doors into one object.
      </p>

      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handle(f);
        }}
      />

      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={state === 'reading'}
        className="mt-3 w-full border border-ink px-4 py-2 font-sans text-sm transition-colors enabled:hover:bg-ink enabled:hover:text-paper disabled:cursor-wait disabled:border-rule disabled:text-faint"
      >
        {state === 'reading' ? 'Reading the document…' : '📄 Upload a photo or PDF'}
      </button>

      {state === 'reading' && (
        <p className="mt-2 font-sans text-[10px] leading-relaxed text-faint">
          Vision takes a few seconds on a phone photo. {fileName}
        </p>
      )}

      {state === 'done' && (
        <div className="mt-3 border-l-2 border-accent py-2 pl-3">
          {message && <p className="font-sans text-xs leading-relaxed text-ink">{message}</p>}
          <p className="mt-2 font-sans text-[10px] leading-relaxed text-faint">
            {found.length > 0
              ? `Read ${found.length} field${found.length === 1 ? '' : 's'}: ${found.join(', ')}.`
              : 'Nothing usable was stated in that document.'}{' '}
            Everything from a document is marked provisional — check it before confirming.
          </p>
        </div>
      )}

      {state === 'error' && (
        <p className="mt-3 border-l-2 border-accent py-2 pl-3 font-sans text-xs text-accent">
          {message}
        </p>
      )}
    </div>
  );
}
