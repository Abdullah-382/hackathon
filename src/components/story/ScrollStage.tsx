'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * The scrollytelling harness.
 *
 * A sticky graphic on one side, stepped prose on the other. Scrolling past a step
 * activates it and the graphic reacts. This is the Pudding pattern, and it needs no
 * library: `position: sticky` plus an IntersectionObserver does the whole job, which
 * keeps the page fast on a judge's laptop and keeps the scrollbar honest.
 *
 * The step is considered active when it crosses the middle of the viewport, so the
 * reader's eye is on the text at the moment the graphic changes.
 */
export function ScrollStage({
  graphic,
  steps,
  onStep,
  side = 'right',
}: {
  /** Rendered sticky. Receives the active step index. */
  graphic: (active: number) => ReactNode;
  steps: ReactNode[];
  onStep?: (index: number) => void;
  side?: 'left' | 'right';
}) {
  const [active, setActive] = useState(0);
  const refs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.step);
          setActive(index);
          onStep?.(index);
        }
      },
      {
        // A thin band across the middle of the screen: a step activates as it arrives
        // there, not when it first peeks in at the bottom.
        rootMargin: '-45% 0px -45% 0px',
        threshold: 0,
      },
    );

    for (const el of refs.current) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [onStep, steps.length]);

  const graphicFirst = side === 'left';

  return (
    <div
      className={`relative grid gap-x-12 md:grid-cols-2 ${graphicFirst ? '' : 'md:[direction:ltr]'}`}
    >
      <div
        className={`sticky top-0 hidden h-screen items-center md:flex ${graphicFirst ? 'md:order-1' : 'md:order-2'}`}
      >
        <div className="w-full">{graphic(active)}</div>
      </div>

      {/* On narrow screens the graphic rides above the text instead of beside it. */}
      <div className="sticky top-0 z-10 -mx-5 mb-6 border-b border-rule bg-paper/95 px-5 py-4 backdrop-blur md:hidden">
        {graphic(active)}
      </div>

      <div className={graphicFirst ? 'md:order-2' : 'md:order-1'}>
        {steps.map((step, i) => (
          <div
            key={i}
            data-step={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            className="flex min-h-[70vh] items-center py-6 md:min-h-[85vh]"
          >
            <div
              className={`transition-opacity duration-500 ${
                i === active ? 'opacity-100' : 'opacity-45'
              }`}
            >
              {step}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One prose beat. Kept narrow — a measure this wide is what makes long scroll readable. */
export function Step({
  kicker,
  children,
}: {
  kicker?: string;
  children: ReactNode;
}) {
  return (
    <div className="max-w-[34ch]">
      {kicker && (
        <p className="mb-3 font-sans text-[10px] uppercase tracking-[0.2em] text-accent">
          {kicker}
        </p>
      )}
      <div className="font-serif text-xl leading-[1.55] md:text-2xl">{children}</div>
    </div>
  );
}
