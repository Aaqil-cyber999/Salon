const PUBLIC_SHOP_PATH = "shop";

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
  const prefix = base.replace(/\/+$/, "");
  return new URL(
    `${prefix}/${PUBLIC_SHOP_PATH}/${encodeURIComponent(slug)}`,
    origin,
  ).toString();
}
