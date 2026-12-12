import { Link } from "react-router-dom";

const logoSrc = `${import.meta.env.BASE_URL}logo-128.png`;

/** Illustrated tools mark on a paper tile. Mirrors public/logo.png. */
export function BrandMark({
  size = 36,
  className,
}: {
  size?: number;
  /** Kept for call sites that used the old dark-surface badge. */
  onDark?: boolean;
  className?: string;
}) {
  return (
    <span
      className={
        "inline-flex shrink-0 items-center justify-center overflow-hidden bg-paper ring-1 ring-ink-950/10 " +
        (className ?? "")
      }
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.24) }}
    >
      <img
        src={logoSrc}
        alt=""
        width={size}
        height={size}
        className="h-full w-full object-cover"
      />
    </span>
  );
}

export function Logo({
  to = "/",
  dark = false,
  compact = false,
  responsive = false,
}: {
  to?: string;
  dark?: boolean;
  compact?: boolean;
  /** Hide the wordmark on phones, show it from `sm` up. */
  responsive?: boolean;
}) {
  return (
    <Link to={to} className="inline-flex min-w-0 items-center gap-2.5">
      <BrandMark size={38} onDark={dark} className="shrink-0" />
      {compact ? null : (
        <span
          className={
            "text-[17px] font-semibold tracking-tight " +
            (responsive ? "hidden sm:inline " : "") +
            (dark ? "text-paper" : "text-ink-950")
          }
        >
          book<span className="accent-text">barber.lk</span>
        </span>
      )}
    </Link>
  );
}

export function ShopMark({
  name,
  logoUrl,
  size = 56,
}: {
  name: string;
  logoUrl?: string | null;
  size?: number;
}) {
  const label = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={name}
        width={size}
        height={size}
        className="shrink-0 rounded-2xl object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-2xl accent-bg font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.32 }}
    >
      {label || "B"}
    </span>
  );
}
