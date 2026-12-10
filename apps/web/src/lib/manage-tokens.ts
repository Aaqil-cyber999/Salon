const storageKey = (slug: string) => `bb-manage:${slug}`;
const MAX_TOKENS = 4;

/* Remembering the manage token lets this device recognise its own booking
 * later (for example, to focus the live queue on their barber). It is the
 * same secret as the manage link, so it stays on the device only. */
export function readManageTokens(slug: string): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (value): value is string =>
            typeof value === "string" && value.length > 0,
        )
      : [];
  } catch {
    return [];
  }
}

export function saveManageToken(slug: string, token: string) {
  if (!slug || !token) return;
  try {
    const next = [
      token,
      ...readManageTokens(slug).filter((value) => value !== token),
    ].slice(0, MAX_TOKENS);
    window.localStorage.setItem(storageKey(slug), JSON.stringify(next));
  } catch {
    /* Private mode may block storage. */
  }
}
