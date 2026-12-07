export function accentVars(color: string | null | undefined): Record<string, string> {
  const accent = /^#[0-9a-fA-F]{6}$/.test(color ?? "") ? (color as string) : "#147A5F";
  return {
    "--accent": accent,
    "--accent-soft": `${accent}1A`,
    "--accent-contrast": contrastText(accent),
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
