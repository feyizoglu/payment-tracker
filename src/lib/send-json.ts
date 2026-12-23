// Sends a change to the API. Resolves to null when it was stored, else to the reason to show.
export async function sendJson(url: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body: unknown, fallback: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    if (res.ok) return null;
    const reply = await res.json().catch(() => null);
    return typeof reply?.error === "string" ? reply.error : fallback;
  } catch {
    return fallback;
  }
}
