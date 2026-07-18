/**
 * Thin ElevenLabs REST client. Everything that talks to their API goes through here so
 * there is one place that knows about auth, base URL, and error shape.
 *
 * Not `server-only`: scripts/provision-agents.ts and scripts/eval/* import this under
 * tsx, outside the react-server condition.
 */

const BASE = 'https://api.elevenlabs.io';

export class ElevenLabsError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: string,
  ) {
    super(`ElevenLabs ${status} on ${path}: ${body.slice(0, 400)}`);
    this.name = 'ElevenLabsError';
  }
}

function apiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error('ELEVENLABS_API_KEY is not set');
  return key;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'xi-api-key': apiKey(),
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const text = await res.text();
  if (!res.ok) throw new ElevenLabsError(res.status, path, text);
  return (text ? JSON.parse(text) : {}) as T;
}

// ─── Subscription / credits ───────────────────────────────────────────────────

export interface SubscriptionResponse {
  tier: string;
  character_count: number;
  character_limit: number;
  status: string;
}

export function getSubscription(): Promise<SubscriptionResponse> {
  return request<SubscriptionResponse>('/v1/user/subscription');
}

// ─── Agents ───────────────────────────────────────────────────────────────────

export interface CreateAgentResponse {
  agent_id: string;
}

export function createAgent(payload: unknown): Promise<CreateAgentResponse> {
  return request<CreateAgentResponse>('/v1/convai/agents/create', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAgent(agentId: string, payload: unknown): Promise<unknown> {
  return request(`/v1/convai/agents/${agentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteAgent(agentId: string): Promise<unknown> {
  return request(`/v1/convai/agents/${agentId}`, { method: 'DELETE' });
}

export interface AgentSummary {
  agent_id: string;
  name: string;
  tags?: string[];
}

export async function listAgents(): Promise<AgentSummary[]> {
  const res = await request<{ agents: AgentSummary[] }>('/v1/convai/agents?page_size=100');
  return res.agents ?? [];
}

export function getAgent(agentId: string): Promise<Record<string, unknown>> {
  return request(`/v1/convai/agents/${agentId}`);
}

// ─── Tools ────────────────────────────────────────────────────────────────────

export interface CreateToolResponse {
  id: string;
}

export function createTool(payload: unknown): Promise<CreateToolResponse> {
  return request<CreateToolResponse>('/v1/convai/tools', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function listTools(): Promise<Array<{ id: string; tool_config?: { name?: string } }>> {
  const res = await request<{ tools: Array<{ id: string; tool_config?: { name?: string } }> }>(
    '/v1/convai/tools',
  );
  return res.tools ?? [];
}

export function deleteTool(toolId: string): Promise<unknown> {
  return request(`/v1/convai/tools/${toolId}`, { method: 'DELETE' });
}

// ─── Conversations ────────────────────────────────────────────────────────────

export interface ConversationDetail {
  conversation_id: string;
  status: string;
  transcript?: Array<{ role: string; message: string; time_in_call_secs: number }>;
  metadata?: { call_duration_secs?: number };
  analysis?: { data_collection_results?: Record<string, { value: unknown }> };
}

export function getConversation(conversationId: string): Promise<ConversationDetail> {
  return request<ConversationDetail>(`/v1/convai/conversations/${conversationId}`);
}

/** WebRTC credential for a browser session. NOT a signed URL — see contract. */
export function getConversationToken(agentId: string): Promise<{ token: string }> {
  return request<{ token: string }>(
    `/v1/convai/conversation/token?agent_id=${encodeURIComponent(agentId)}`,
  );
}
