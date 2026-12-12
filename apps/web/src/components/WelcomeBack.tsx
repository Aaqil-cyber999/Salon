import { useEffect, useRef } from "react";
import { useAuth } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import { useMe } from "../lib/shop";
import { useToast } from "./ui";

const ACTIVE_SHOP_KEY = "barberbook.activeShopId";

function emailName(email: string): string {
  const local = email.split("@")[0] ?? "";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(" ");
}

/** The barber's salon: the one they last opened, else their first membership. */
function barberShopName(
  memberships: Array<{ shopId: string; shopName: string; role: "owner" | "staff" }>,
): string | null {
  const staff = memberships.filter((entry) => entry.role === "staff");
  if (staff.length === 0) return null;
  let storedId: string | null = null;
  try {
    storedId = window.localStorage.getItem(ACTIVE_SHOP_KEY);
  } catch {
    /* Storage can be blocked in private mode. */
  }
  return (staff.find((entry) => entry.shopId === storedId) ?? staff[0])!.shopName || null;
}

/**
 * Greets a returning account once per app open, after the persisted session
 * resolves. A sign-in later in the session is greeted by the login screen, so
 * this only covers reopened tabs and installed PWAs.
 */
export function WelcomeBack() {
  const { loading, session } = useAuth();
  const me = useMe();
  const { t } = useI18n();
  const toast = useToast();
  const bootChecked = useRef(false);
  const greetPending = useRef(false);
  const greeted = useRef(false);

  useEffect(() => {
    if (loading || bootChecked.current) return;
    bootChecked.current = true;
    if (session) greetPending.current = true;
  }, [loading, session]);

  const data = me.data;

  useEffect(() => {
    if (!greetPending.current || greeted.current || !data) return;
    greeted.current = true;
    const name =
      data.profile.fullName?.trim() || emailName(data.profile.email);
    const shopName = barberShopName(data.memberships);
    toast.push({
      tone: "welcome",
      title: name ? t("Welcome back, {name}", { name }) : t("Welcome back."),
      description: shopName ? t("Barber at {shop}", { shop: shopName }) : undefined,
    });
  }, [data, t, toast]);

  return null;
}
