import { useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useMe } from "../../lib/shop";
import { useI18n } from "../../lib/i18n";
import { Logo } from "../../components/brand";
import { LanguageSwitcher } from "../../components/language-switcher";
import {
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  useToast,
} from "../../components/ui";
import { CheckIcon, GlobeIcon, LogOutIcon, ScissorsIcon } from "../../components/icons";
import {
  AuthLoadingScreen,
  SessionUnavailableScreen,
} from "../../components/auth-states";

const perks = [
  "A public booking page at /shop/your-shop",
  "Live availability that cannot double-book a barber",
  "Walk-ins, approvals and today's queue on one screen",
  "Share your link on WhatsApp and Instagram",
];

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export default function OnboardingPage() {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const me = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  const suggestedSlug = useMemo(() => toSlug(name), [name]);
  const finalSlug = slugTouched ? slug : suggestedSlug;

  const create = useMutation({
    mutationFn: () =>
      api.post<{ shopId: string; slug: string }>(
        "/shops",
        { name: name.trim(), slug: finalSlug },
        { auth: true },
      ),
    onSuccess: async () => {
      toast.push({
        tone: "success",
        title: t("Shop request sent."),
        description: t(
          "A platform administrator will review and approve your shop.",
        ),
      });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      navigate("/dashboard/today", { replace: true });
    },
    onError: (caught) => {
      if (caught instanceof ApiError) {
        if (caught.status === 403 || caught.code === "forbidden") {
          setBlocked(true);
          return;
        }
        setError(caught.message);
        return;
      }
      setError(t("Could not create the shop. Please try again."));
    },
  });

  if (me.isLoading) return <AuthLoadingScreen />;

  if (me.isError && !me.data) {
    return (
      <SessionUnavailableScreen
        title="We can't load your account"
        description="You're still signed in. Check your connection and try again."
        onRetry={() => {
          void me.refetch();
        }}
      />
    );
  }

  if (me.data && me.data.memberships.length > 0) {
    return <Navigate to="/dashboard/today" replace />;
  }

  const slugValid = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(finalSlug);

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Logo />
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          {user?.email ? (
            <span className="hidden text-xs text-ink-400 sm:inline">{user.email}</span>
          ) : null}
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-500 transition hover:bg-ink-100 hover:text-ink-900"
          >
            <LogOutIcon size={15} /> {t("Sign out")}
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-6 lg:grid-cols-[1fr_1fr] lg:items-start lg:py-12">
        <section className="hidden lg:block">
          <span className="theme-dark inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-950 text-gold-400">
            <ScissorsIcon size={23} />
          </span>
          <h1 className="mt-5 text-4xl font-semibold leading-tight text-ink-950">
            {t("Set up your shop.")}
            <br />
            {t("Take bookings today.")}
          </h1>
          <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-500">
            {t(
              "One account can run more than one shop. You can invite barbers and fine-tune every rule once you are in.",
            )}
          </p>
          <ul className="mt-7 space-y-3">
            {perks.map((perk) => (
              <li key={perk} className="flex items-start gap-3 text-sm text-ink-700">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                  <CheckIcon size={13} />
                </span>
                {t(perk)}
              </li>
            ))}
          </ul>
        </section>

        <Card className="p-6 sm:p-8">
          <h2 className="text-2xl font-semibold text-ink-950">{t("Create your shop")}</h2>
          <p className="mt-1 text-sm text-ink-500">
            {t("Start with the name and public link. You can change them later.")}
          </p>

          {blocked ? (
            <div className="mt-5 space-y-3">
              <ErrorState
                message={t(
                  "Self-service shop creation is currently closed. Ask the bookbarber.lk team to set up your shop, then refresh this page.",
                )}
              />
              <Button variant="secondary" onClick={() => void me.refetch()}>
                {t("Check again")}
              </Button>
            </div>
          ) : (
            <form
              className="mt-6 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                if (name.trim().length < 2) {
                  setError(t("Enter your shop name."));
                  return;
                }
                if (!slugValid) {
                  setError(
                    t("Use a link of 3–40 lowercase letters, numbers or hyphens."),
                  );
                  return;
                }
                create.mutate();
              }}
            >
              <Field label={t("Shop name")} required>
                <Input
                  placeholder="Ceylon Fade Studio"
                  autoFocus
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>

              <Field
                label={t("Public link")}
                required
                hint={
                  <span className="inline-flex items-center gap-1">
                    <GlobeIcon size={12} /> barberbook.lk/shop/
                    <span className="font-medium text-ink-600">
                      {finalSlug || "your-shop"}
                    </span>
                  </span>
                }
              >
                <Input
                  placeholder="ceylon-fade"
                  value={finalSlug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setSlug(toSlug(event.target.value));
                  }}
                  onBlur={() => {
                    if (!slugTouched) setSlug(suggestedSlug);
                  }}
                />
              </Field>

              {error ? <ErrorState message={error} /> : null}

              <Button
                type="submit"
                variant="accent"
                className="w-full"
                size="lg"
                loading={create.isPending}
                disabled={!name.trim() || !slugValid}
              >
                {t("Create shop")}
              </Button>
              <p className="text-center text-[11px] leading-relaxed text-ink-400">
                {t(
                  "Your shop stays hidden from customers until a platform administrator approves it. You can set up services and hours in the meantime.",
                )}
              </p>
            </form>
          )}
        </Card>
      </main>
    </div>
  );
}
