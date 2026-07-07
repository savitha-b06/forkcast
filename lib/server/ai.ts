import Anthropic from "@anthropic-ai/sdk";

export const SONNET = "claude-sonnet-4-6";
export const HAIKU = "claude-haiku-4-5-20251001";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new ApiKeyMissingError();
  }
  if (!client) {
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return client;
}

export class ApiKeyMissingError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY is not set. Add it to .env.local and restart the dev server.");
    this.name = "ApiKeyMissingError";
  }
}

export function stripFences(text: string): string {
  let t = text.trim();
  t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  // If there's still leading prose, grab from the first { or [ to the last } or ].
  const firstBrace = Math.min(
    ...["{", "["].map((c) => {
      const i = t.indexOf(c);
      return i === -1 ? Infinity : i;
    })
  );
  const lastBrace = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (firstBrace !== Infinity && lastBrace > firstBrace) {
    t = t.slice(firstBrace, lastBrace + 1);
  }
  return t;
}

type MessageContent = string | Anthropic.MessageParam["content"];

type CallOpts<T> = {
  model: string;
  system: string;
  userContent: MessageContent;
  maxTokens?: number;
  /** Return the validated value, or throw to trigger a retry. */
  validate: (parsed: unknown) => T;
};

async function callOnce(
  model: string,
  system: string,
  userContent: MessageContent,
  maxTokens: number
): Promise<string> {
  const anthropic = getClient();
  const send = (m: string) =>
    anthropic.messages.create({
      model: m,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: userContent }],
    });
  let response: Anthropic.Message;
  try {
    response = await send(model);
  } catch (err) {
    // If the requested model string errors, fall back to Sonnet and log it.
    const status = (err as { status?: number })?.status;
    if (model !== SONNET && (status === 404 || status === 400)) {
      console.warn(`[forkcast] model "${model}" failed (${status}); falling back to ${SONNET}`);
      response = await send(SONNET);
    } else {
      throw err;
    }
  }
  const block = response.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") throw new Error("Empty model response");
  return block.text;
}

/**
 * Call a model expecting strict JSON. Strips fences, validates the shape,
 * auto-retries once on parse/validation failure.
 */
export async function callJSON<T>(opts: CallOpts<T>): Promise<T> {
  const maxTokens = opts.maxTokens ?? 2048;
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await callOnce(opts.model, opts.system, opts.userContent, maxTokens);
    try {
      const parsed = JSON.parse(stripFences(text));
      return opts.validate(parsed);
    } catch (err) {
      lastError = err;
      console.warn(`[forkcast] JSON parse/validate failed (attempt ${attempt + 1}):`, err);
    }
  }
  throw new Error(
    `Model returned invalid JSON after retry: ${lastError instanceof Error ? lastError.message : String(lastError)}`
  );
}

export function errorResponse(err: unknown): { message: string; status: number } {
  if (err instanceof ApiKeyMissingError) {
    return { message: err.message, status: 500 };
  }
  const status = (err as { status?: number })?.status;
  if (status === 401) return { message: "Invalid Anthropic API key.", status: 500 };
  if (status === 429) return { message: "Rate limited by the AI service. Try again in a moment.", status: 429 };
  if (status === 529) return { message: "AI service is overloaded. Try again in a moment.", status: 503 };
  return {
    message: err instanceof Error ? err.message : "Unexpected error calling the AI service.",
    status: 500,
  };
}
