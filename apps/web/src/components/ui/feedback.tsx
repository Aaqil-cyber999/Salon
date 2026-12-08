import { AlertIcon } from "../icons";

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-danger-100 bg-danger-50/60 p-4 text-sm text-danger-600">
      <div className="flex items-start gap-3">
        <AlertIcon size={18} className="mt-0.5 shrink-0" />
        <div className="flex-1">
          <p>{message}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 font-semibold underline underline-offset-2"
            >
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
