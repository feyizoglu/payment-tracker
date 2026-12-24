/** Opens the browser's share menu, or copies the text where there is none. */
export async function shareText(text: string): Promise<"shared" | "copied" | "failed"> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return "shared";
    } catch (e) {
      // The person closed the menu, or pressed again while it was open.
      if (e instanceof DOMException && ["AbortError", "InvalidStateError"].includes(e.name)) return "shared";
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
