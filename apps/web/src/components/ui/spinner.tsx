import { cn } from "../../lib/cn";

/**
 * Snip loader: two scissor blades open and close. Used everywhere the app
 * waits (sign-in, route loading, admin gates, button submits).
 */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cn("overflow-visible", className)}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="status"
      aria-label="Loading"
    >
      <g className="bb-snip-blade-a">
        <circle cx="6.4" cy="10.6" r="2.7" fill="none" />
        <path d="M8.6 12.2 13.5 16 28 8.5" />
      </g>
      <g className="bb-snip-blade-b">
        <circle cx="6.4" cy="21.4" r="2.7" fill="none" />
        <path d="M8.6 19.8 13.5 16 28 23.5" />
      </g>
    </svg>
  );
}
