import type { Metadata } from 'next';
import './globals.css';
import { DisclosureStrip } from '@/components/common/DisclosureStrip';

export const metadata: Metadata = {
  title: 'The Negotiator — an AI that phones movers and haggles',
  description:
    'An AI voice agent that calls moving companies, negotiates with competing quotes as leverage, and reports back with transcript evidence for every claim.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper text-ink antialiased">
        <DisclosureStrip />
        {children}
        <footer className="mx-auto mt-24 max-w-measure border-t border-rule px-5 py-10 font-sans text-xs leading-relaxed text-faint">
          <p>
            Built for Hack-Nation 2026, ElevenLabs Challenge 01. The counterparties are
            voice agents we authored, each with a hidden reservation price — a setup the
            challenge brief permits explicitly. Their prompts and floors are published so
            every number here can be checked.
          </p>
        </footer>
      </body>
    </html>
  );
}
