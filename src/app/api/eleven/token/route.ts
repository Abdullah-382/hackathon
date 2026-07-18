import { NextResponse } from 'next/server';
import { getConversationToken, getAgent } from '@/lib/elevenlabs/client';
import { loadAgentIds } from '@/lib/elevenlabs/agent-ids';

/**
 * Mints a WebRTC conversation token for the judge's browser session.
 *
 * MUST be `conversationToken`, not `signedUrl`. `signedUrl` is the WEBSOCKET credential
 * and silently pins the session to WebSocket transport; the widely-copied Next.js
 * quickstart uses it, which is a trap. Voice runs over WebRTC.
 *
 * Never cached — a cached short-lived credential produces intermittent connection
 * failures that are miserable to debug.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const ids = loadAgentIds();
    const { token } = await getConversationToken(ids.estimator);

    // Return the agent's ACTUAL registered client tools so the browser can assert against
    // reality rather than against its own local constant. Asserting a literal against
    // itself is vacuous — it passes while the remote agent has no tool registered, which
    // is exactly the silent failure the assertion exists to catch.
    let registeredTools: string[] = [];
    try {
      const agent = (await getAgent(ids.estimator)) as {
        conversation_config?: { agent?: { prompt?: { tools?: Array<{ name?: string }> } } };
      };
      registeredTools =
        agent.conversation_config?.agent?.prompt?.tools
          ?.map((t) => t.name)
          .filter((n): n is string => Boolean(n)) ?? [];
    } catch {
      // Non-fatal: the session can still run, we just cannot verify the tool list.
    }

    return NextResponse.json(
      { token, agentId: ids.estimator, registeredTools },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not mint a conversation token' },
      { status: 500 },
    );
  }
}
