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

/* Every booking token this device has seen, newest first. Used by the
 * notification bell to enable reminders for all saved bookings at once. */
export function readAllManageTokens(): { slug: string; token: string }[] {
  try {
    const entries: { slug: string; token: string }[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key?.startsWith("bb-manage:")) continue;
      const slug = key.slice("bb-manage:".length);
      for (const token of readManageTokens(slug)) {
        entries.push({ slug, token });
      }
    }
    return entries;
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
