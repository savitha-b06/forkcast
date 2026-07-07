"use client";

/** POST JSON to one of our API routes; throws Error with a friendly message on failure. */
export async function postJSON<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // fall through
  }
  if (!res.ok) {
    const msg = (data as { error?: string })?.error;
    throw new Error(msg || `Request failed (${res.status}). Try again.`);
  }
  return data as T;
}
