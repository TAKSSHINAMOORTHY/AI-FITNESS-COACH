import { fetchWithAuth } from './auth';

interface ChatContext {
  [key: string]: unknown;
}

interface ChatResponseJson {
  reply?: string;
}

// Calls the backend AI endpoint. Returns null if unavailable.
export async function chatWithAI(prompt: string, context: ChatContext = {}, conversationHistory: string[] = []): Promise<string | null> {
  try {
    const res = await fetchWithAuth('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, context, conversationHistory }),
    });
    if (!res.ok) return null;
    // Prefer JSON { reply } but support plain text
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as ChatResponseJson;
      return data?.reply ?? null;
    }
    const text = await res.text();
    return text || null;
  } catch {
    return null;
  }
}
