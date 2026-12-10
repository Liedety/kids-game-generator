export interface ShareGameOptions {
  title: string;
  text?: string;
  url: string;
}

export type ShareOutcome = "shared" | "copied" | "unsupported";

export async function shareGameLink(opts: ShareGameOptions): Promise<ShareOutcome> {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;

  if (nav && typeof nav.share === "function") {
    try {
      await nav.share({
        title: opts.title,
        text: opts.text,
        url: opts.url,
      });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "unsupported";
      }
      // Fall through to clipboard fallback if Web Share fails
    }
  }

  if (nav?.clipboard && typeof nav.clipboard.writeText === "function") {
    try {
      await nav.clipboard.writeText(opts.url);
      return "copied";
    } catch {
      return "unsupported";
    }
  }

  return "unsupported";
}
