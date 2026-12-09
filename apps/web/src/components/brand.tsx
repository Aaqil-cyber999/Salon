import { Link } from "react-router-dom";

/** Ink badge with a cream "B" and a gold ring. Mirrors public/icon.svg. */
export function BrandMark({
  size = 36,
  onDark = false,
  className,
}: {
  size?: number;
  onDark?: boolean;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      className={className}
      aria-hidden="true"
    >
      <rect width="512" height="512" rx="112" fill={onDark ? "#F7F3EC" : "#171614"} />
      <circle
        cx="256"
        cy="256"
        r="184"
        fill="none"
        stroke="#C89B3C"
        strokeWidth="7"
        strokeOpacity="0.55"
      />
      <g
        fill="none"
        stroke={onDark ? "#171614" : "#F7F3EC"}
        strokeWidth="34"
        strokeLinecap="square"
      >
        <path d="M200 136 V 384" />
        <path d="M200 136 H282 A58 58 0 0 1 282 252 H200" />
        <path d="M200 252 H298 A66 66 0 0 1 298 384 H200" />
      </g>
    </svg>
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
      <BrandMark size={36} onDark={dark} className="shrink-0" />
      {compact ? null : (
        <span
          className={
            "text-[17px] font-semibold tracking-tight " +
            (responsive ? "hidden sm:inline " : "") +
            (dark ? "text-paper" : "text-ink-950")
          }
        >
          Barber<span className="accent-text">Book</span>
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
