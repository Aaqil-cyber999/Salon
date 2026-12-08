import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMe, useActiveShop } from "../../lib/shop";
import { useAuth } from "../../lib/auth";
import { cn } from "../../lib/cn";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  PageHeader,
  useToast,
} from "../../components/ui";
import {
  CheckIcon,
  ChevronRightIcon,
  GlobeIcon,
  LockIcon,
  LogOutIcon,
  ShieldIcon,
  UserIcon,
} from "../../components/icons";

export default function AccountPage() {
  const { user, updatePassword, signOut } = useAuth();
  const me = useMe();
  const { active, memberships, setShopId } = useActiveShop();
  const navigate = useNavigate();
  const toast = useToast();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const profile = me.data?.profile;
  const name = profile?.fullName?.trim() || user?.email?.split("@")[0] || "Account";

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      await updatePassword(password);
      setPassword("");
      setConfirm("");
      toast.push({
        tone: "success",
        title: "Password updated.",
        description: "Use your new password next time you sign in.",
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update the password.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      navigate("/", { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Account & security"
        description="Your sign-in, shops and access."
      />

      <Card className="p-5">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl accent-soft accent-text">
            <UserIcon size={22} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-ink-950">{name}</p>
            <p className="truncate text-sm text-ink-500">{user?.email}</p>
          </div>
          {me.data?.isPlatformAdmin ? (
            <Badge tone="gold" className="ml-auto shrink-0">
              Platform admin
            </Badge>
          ) : null}
        </div>
        {profile?.phone ? (
          <p className="mt-3 border-t border-ink-100 pt-3 text-xs text-ink-500">
            Phone on file: {profile.phone}
          </p>
        ) : null}
      </Card>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-400">
          Your shops
        </h2>
        {memberships.length === 0 ? (
          <Card className="p-4 text-sm text-ink-500">
            You do not belong to a shop yet.
          </Card>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-ink-100 bg-paper">
            {memberships.map((membership, index) => {
              const isActive = membership.shopId === active?.shopId;
              return (
                <div
                  key={membership.shopId}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3.5",
                    index > 0 && "border-t border-ink-100",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink-950">
                        {membership.shopName}
                      </span>
                      {isActive ? <Badge tone="success">Current</Badge> : null}
                    </span>
                    <span className="block text-xs capitalize text-ink-500">
                      {membership.role} · /shop/{membership.shopSlug}
                    </span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!isActive ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setShopId(membership.shopId);
                          toast.push({ tone: "info", title: `Switched to ${membership.shopName}.` });
                          navigate("/dashboard/today");
                        }}
                      >
                        <CheckIcon size={14} /> Switch
                      </Button>
                    ) : null}
                    <Link
                      to={`/shop/${membership.shopSlug}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-400 transition hover:bg-ink-100 hover:text-ink-800"
                      aria-label={`View ${membership.shopName} public page`}
                    >
                      <GlobeIcon size={16} />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {me.data?.isPlatformAdmin ? (
        <Link
          to="/admin"
          className="flex items-center gap-3 rounded-2xl border border-gold-400/40 bg-gold-400/10 px-4 py-3.5 transition hover:bg-gold-400/15"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-400/20 text-gold-600">
            <ShieldIcon size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink-950">
              Platform admin
            </span>
            <span className="block text-xs text-ink-500">
              Manage all shops, suspensions and platform stats
            </span>
          </span>
          <ChevronRightIcon size={16} className="text-ink-300" />
        </Link>
      ) : null}

      <Card className="p-5">
        <div className="flex items-center gap-2">
          <LockIcon size={17} className="text-ink-400" />
          <h2 className="text-sm font-semibold text-ink-900">Change password</h2>
        </div>
        <p className="mt-1 text-xs text-ink-500">
          You are signed in, so you can set a new password right here.
        </p>
        <form className="mt-4 space-y-3" onSubmit={changePassword}>
          <Field label="New password" required>
            <Input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
            />
          </Field>
          <Field label="Confirm new password" required>
            <Input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="Repeat the password"
            />
          </Field>
          {error ? <ErrorState message={error} /> : null}
          <Button type="submit" variant="accent" loading={saving} disabled={!password}>
            Update password
          </Button>
        </form>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-ink-900">Sign out</h2>
        <p className="mt-1 text-xs text-ink-500">
          You will need your email and password to sign back in.
        </p>
        <Button
          variant="secondary"
          className="mt-4 text-danger-600"
          loading={signingOut}
          onClick={() => void handleSignOut()}
        >
          <LogOutIcon size={16} /> Sign out
        </Button>
      </Card>
    </div>
  );
}
