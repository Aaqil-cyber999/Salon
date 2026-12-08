import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  back,
  action,
}: {
  title: string;
  description?: string;
  back?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-start gap-2">
        {back}
        <div>
          <h1 className="text-2xl font-semibold text-ink-950 sm:text-3xl">{title}</h1>
          {description ? (
            <p className="mt-1 text-sm text-ink-500">{description}</p>
          ) : null}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const label = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full accent-soft text-xs font-bold accent-text"
      style={{ width: size, height: size }}
    >
      {label || "B"}
    </span>
  );
}
