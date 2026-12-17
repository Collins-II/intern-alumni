import "server-only";

export type Opportunity = {
  id: number; company: string; industry: string; title: string; description: string;
  location: string | null; workMode: string; type: string; stipend: string | null;
  compensation?: string | null; experience?: string | null;
  skills: string[]; deadline: string | null; createdAt: string;
  lastActivityAt?: string | null; lastResponseAt?: string | null;
};

export class BridgeError extends Error {
  constructor(message: string, public readonly status?: number) { super(message); }
}

export async function bridge<T>(path: string, init?: RequestInit): Promise<T> {
  const key = process.env.INTERNBRIDGE_API_KEY;
  if (!key) throw new BridgeError("InternBridge is not configured. Set INTERNBRIDGE_API_KEY on the server.");
  const origin = process.env.INTERNBRIDGE_ORIGIN || "http://localhost:4000";
  let response: Response;
  try {
    response = await fetch(`${origin.replace(/\/$/, "")}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", ...init?.headers },
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new BridgeError("InternBridge is unavailable. Please try again later.");
  }
  if (!response.ok) {
    if (response.status === 401) throw new BridgeError("InternBridge rejected the API key. Check the server configuration.");
    if (response.status === 409) throw new BridgeError("You have already applied for this opportunity.");
    if (response.status === 404) throw new BridgeError("This opportunity is no longer available.", 404);
    if (response.status >= 500) throw new BridgeError(`InternBridge is temporarily unavailable (${response.status}). Please try again later.`);
    throw new BridgeError(`InternBridge request failed (${response.status}). Please try again later.`);
  }
  try {
    return await response.json() as T;
  } catch {
    throw new BridgeError("InternBridge returned unreadable data. Please try again later.");
  }
}
