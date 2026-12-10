import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import type { MeResponse } from "@barberbook/shared";
import { fetchMe } from "./me";
import { useAuth } from "./auth";

const STORAGE_KEY = "barberbook.activeShopId";

export function useMe() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["me", user?.id],
    queryFn: () => fetchMe(),
    enabled: Boolean(user),
  });
}

type ActiveShopContextValue = {
  me: MeResponse | undefined;
  memberships: MeResponse["memberships"];
  active: MeResponse["memberships"][number] | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  setShopId: (shopId: string) => void;
};

const ActiveShopContext = createContext<ActiveShopContextValue | null>(null);

export function ActiveShopProvider({ children }: { children: ReactNode }) {
  const query = useMe();
  const memberships = query.data?.memberships ?? [];
  const [storedId, setStoredId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  });

  /* Prefer the remembered shop, then any approved shop, then a pending one. */
  const active =
    memberships.find((membership) => membership.shopId === storedId) ??
    memberships.find((membership) => membership.shopStatus === "active") ??
    memberships[0];

  useEffect(() => {
    if (!active) return;
    try {
      localStorage.setItem(STORAGE_KEY, active.shopId);
    } catch {
      // Private browsing may deny storage; selection still works in memory.
    }
    if (storedId !== active.shopId) setStoredId(active.shopId);
  }, [active, storedId]);

  const value = useMemo<ActiveShopContextValue>(
    () => ({
      me: query.data,
      memberships,
      active,
      isLoading: query.isLoading,
      isError: query.isError,
      refetch: () => {
        void query.refetch();
      },
      setShopId: setStoredId,
    }),
    [query.data, memberships, active, query.isLoading, query.isError, query.refetch],
  );

  return (
    <ActiveShopContext.Provider value={value}>
      {children}
    </ActiveShopContext.Provider>
  );
}

export function useActiveShop(): ActiveShopContextValue {
  const context = useContext(ActiveShopContext);
  if (!context) {
    throw new Error("useActiveShop must be used inside ActiveShopProvider");
  }
  return context;
}

/** The selected shop id, or an empty string while memberships load. */
export function useActiveShopId(): string {
  const { active } = useActiveShop();
  return active?.shopId ?? "";
}
