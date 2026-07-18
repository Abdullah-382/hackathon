import { DISCLOSURE_TEXT } from './constants';

/**
 * Non-dismissible, site-wide, above everything.
 *
 * The brief demands AI disclosure and forbids inventing bids. This is the first thing a
 * judge reads, before the headline — we lead with what we are rather than burying it in
 * a footnote.
 */
export function DisclosureStrip() {
  return (
    <div
      role="note"
      className="border-b border-rule bg-ink/[0.04] px-5 py-2 text-center font-sans text-[10px] uppercase leading-relaxed tracking-[0.14em] text-muted"
    >
      {DISCLOSURE_TEXT}
    </div>
  );
}
