import { BrandMark } from "./brand";
import { Button, Card, Spinner } from "./ui";
import { useI18n } from "../lib/i18n";

/**
 * Shown while the stored session is being read, so signed-in users never
 * flash the login page on a cold or slow app start.
 */
export function AuthLoadingScreen() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream px-4">
      <BrandMark size={44} />
      <Spinner className="h-7 w-7 text-brand-600" />
      <p className="text-xs font-medium text-ink-400">{t("Checking your session…")}</p>
    </div>
  );
}

/**
 * The session is still on the device but its access token could not be
 * refreshed (launching offline, server unreachable). Never send the user to
 * the login page for this; keep them signed in and retry.
 */
export function SessionUnavailableScreen({
  title = "We can't reach the server",
  description = "You're still signed in on this device. Check your connection — we'll reconnect and pick up where you left off.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry: () => void | Promise<void>;
}) {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex min-h-screen max-w-lg items-center px-4 py-16">
      <Card className="w-full p-6">
        <BrandMark size={40} />
        <h1 className="mt-4 text-xl font-semibold text-ink-950">{t(title)}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">{t(description)}</p>
        <Button
          type="button"
          variant="secondary"
          className="mt-5"
          onClick={() => void onRetry()}
        >
          {t("Try again")}
        </Button>
      </Card>
    </div>
  );
}
