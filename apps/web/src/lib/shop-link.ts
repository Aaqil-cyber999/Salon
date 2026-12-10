const PUBLIC_SHOP_PATH = "shop";
const WALK_IN_PATH = "walkin";

function shopUrl(
  path: string,
  slug: string,
  origin: string,
  base: string,
): string {
  const prefix = base.replace(/\/+$/, "");
  return new URL(
    `${prefix}/${path}/${encodeURIComponent(slug)}`,
    origin,
  ).toString();
}

/**
 * Absolute, shareable URL for a shop's public page. Respects the deployment
 * base ("/" locally, "/Salon/" on GitHub Pages) so shared links and QR codes
 * never point at the wrong path.
 */
export function shopPublicUrl(
  slug: string,
  origin: string,
  base: string,
): string {
  return shopUrl(PUBLIC_SHOP_PATH, slug, origin, base);
}

/**
 * Absolute URL for the QR walk-in ticket page. Printed and kept at the shop
 * counter so anyone can scan it and join today's live queue.
 */
export function shopWalkInUrl(
  slug: string,
  origin: string,
  base: string,
): string {
  return shopUrl(WALK_IN_PATH, slug, origin, base);
}
