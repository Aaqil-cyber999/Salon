import { Link } from "react-router-dom";
import { cn } from "../lib/cn";
import { ScissorsIcon } from "./icons";

export function Logo({
  to = "/",
  dark = false,
  compact = false,
}: {
  to?: string;
  dark?: boolean;
  compact?: boolean;
}) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5">
      <span
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-xl",
          dark ? "bg-paper text-ink-950" : "theme-dark bg-ink-950 text-gold-400",
        )}
      >
        <ScissorsIcon size={19} />
      </span>
      {compact ? null : (
        <span
          className={cn(
            "text-[17px] font-semibold tracking-tight",
            dark ? "text-paper" : "text-ink-950",
          )}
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
