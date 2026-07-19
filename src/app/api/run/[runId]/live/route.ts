import { subscribe, type LiveFrame } from '@/lib/bridge/broadcast';

/**
 * Streams the live negotiation audio to a listening browser.
 *
 * Server-Sent Events rather than a WebSocket, deliberately: SSE works inside a Next route
 * handler with no custom server, survives proxies that mangle upgrades, and reconnects on
 * its own. Audio is base64 pcm_16000 in the event payload — a little larger on the wire
 * than binary frames, and worth it for not having to run a second server process.
 *
 * Each event carries which side is speaking, so the browser can colour the waveform and
 * pan the channels while the call is still in progress.
 */
export const dynamic = 'force-dynamic';
/** Long-lived by nature: a negotiation runs up to three minutes per call. */
export const maxDuration = 300;

export async function GET(_req: Request, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          closed = true;
        }
      };

      send('ready', { runId });

      const unsubscribe = subscribe(runId, (frame: LiveFrame) => {
        send('audio', frame);
      });

      // Proxies and browsers drop an idle event stream; a comment every 15s keeps it warm
      // without appearing as an event.
      const keepAlive = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(': keep-alive\n\n'));
        } catch {
          closed = true;
        }
      }, 15_000);

      const shutdown = () => {
        if (closed) return;
        closed = true;
        clearInterval(keepAlive);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      _req.signal.addEventListener('abort', shutdown);
      // Hard ceiling so an abandoned tab cannot hold a subscription forever.
      setTimeout(shutdown, 290_000);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // Nginx and similar buffer by default, which would batch the whole call into one
      // delivery at the end — exactly the failure this endpoint exists to fix.
      'X-Accel-Buffering': 'no',
    },
  });
}
