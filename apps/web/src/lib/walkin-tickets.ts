const storageKey = (slug: string) => `bb-walkin:${slug}`;

/* Older builds stored one token; newer ones keep a JSON array so a family
 * can collect several tickets without losing the earlier ones. */
export function readWalkInTokens(slug: string): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    if (!raw) return [];
    if (raw.startsWith("[")) {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter(
            (value): value is string =>
              typeof value === "string" && value.length > 0,
          )
        : [];
    }
    return [raw];
  } catch {
    return [];
  }
}

export function writeWalkInTokens(slug: string, tokens: string[]) {
  try {
    if (tokens.length === 0) window.localStorage.removeItem(storageKey(slug));
    else window.localStorage.setItem(storageKey(slug), JSON.stringify(tokens));
  } catch {
    /* Private mode may block storage; the tickets still work in this tab. */
  }
}
