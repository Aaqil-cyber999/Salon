const storageKey = (slug: string) => `bb-walkin:${slug}`;
const infoKey = (slug: string) => `bb-walkin-info:${slug}`;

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

export const WALKIN_ACTIVE_STATUSES = new Set([
  "pending",
  "confirmed",
  "arrived",
  "in_progress",
]);

export const WALKIN_FINISHED_STATUSES = new Set([
  "completed",
  "cancelled",
  "no_show",
]);

/** What this device last learned about a stored ticket. Kept next to the
 * token so the live queue can highlight "your barber" without spending an
 * RPC on every ticket each time the sheet opens. */
export type WalkInTicketInfo = {
  /** Shop-local date (YYYY-MM-DD) the ticket was joined on. */
  joinedDate: string;
  staffId: string | null;
  staffName: string | null;
  status?: string;
  /** When the status above was last confirmed with the server. */
  checkedAt?: number;
};

function readAllInfo(slug: string): Record<string, WalkInTicketInfo> {
  try {
    const raw = window.localStorage.getItem(infoKey(slug));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, WalkInTicketInfo>;
  } catch {
    return {};
  }
}

function writeAllInfo(slug: string, info: Record<string, WalkInTicketInfo>) {
  try {
    if (Object.keys(info).length === 0) window.localStorage.removeItem(infoKey(slug));
    else window.localStorage.setItem(infoKey(slug), JSON.stringify(info));
  } catch {
    /* Storage may be blocked in private mode. */
  }
}

export function readWalkInTicketInfo(slug: string): Record<string, WalkInTicketInfo> {
  return readAllInfo(slug);
}

export function saveWalkInTicketInfo(
  slug: string,
  token: string,
  info: WalkInTicketInfo,
) {
  if (!slug || !token) return;
  const tokens = new Set(readWalkInTokens(slug));
  const all = readAllInfo(slug);
  all[token] = info;
  for (const key of Object.keys(all)) {
    if (!tokens.has(key)) delete all[key];
  }
  writeAllInfo(slug, all);
}

export function removeWalkInTicket(slug: string, token: string) {
  const next = readWalkInTokens(slug).filter((value) => value !== token);
  writeWalkInTokens(slug, next);
  const all = readAllInfo(slug);
  if (token in all) {
    delete all[token];
    writeAllInfo(slug, all);
  }
}

/** Drop tickets joined on an earlier shop-local day and any metadata left
 * behind without a token. Returns the tokens that remain. */
export function pruneWalkInTickets(slug: string, today: string): string[] {
  const tokens = readWalkInTokens(slug);
  const all = readAllInfo(slug);
  const kept = tokens.filter((token) => {
    const joinedDate = all[token]?.joinedDate;
    return !joinedDate || joinedDate >= today;
  });
  const keptSet = new Set(kept);
  const info = Object.fromEntries(
    Object.entries(all).filter(([token]) => keptSet.has(token)),
  );
  if (kept.length !== tokens.length) writeWalkInTokens(slug, kept);
  if (Object.keys(info).length !== Object.keys(all).length) {
    writeAllInfo(slug, info);
  }
  return kept;
}
