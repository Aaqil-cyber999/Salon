const BRAND_ACCENT = "#147a5f";

/** One shared brand colour across the whole product: shop pages, booking,
 * walk-in tickets and the dashboard all use the same green. Stored per-shop
 * accent values are deliberately ignored. */
export function accentVars(_color?: string | null): Record<string, string> {
  return {
    "--accent": BRAND_ACCENT,
    "--accent-soft": `${BRAND_ACCENT}1A`,
    "--accent-contrast": contrastText(BRAND_ACCENT),
  };
}

function contrastText(hex: string): string {
  const value = hex.replace("#", "");
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
  return luminance > 0.65 ? "#141210" : "#FFFFFF";
}
