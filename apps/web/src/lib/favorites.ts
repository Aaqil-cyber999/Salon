import { useSyncExternalStore } from "react";

export type FavoriteShop = { id: string; slug: string; name: string };

const STORAGE_KEY = "barberbook-favourite-shops";
const EMPTY: FavoriteShop[] = [];
const listeners = new Set<() => void>();
let cache: FavoriteShop[] | null = null;

function read(): FavoriteShop[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    cache = Array.isArray(parsed)
      ? parsed
          .filter(
            (item): item is FavoriteShop =>
              !!item &&
              typeof item === "object" &&
              typeof (item as FavoriteShop).slug === "string" &&
              typeof (item as FavoriteShop).name === "string",
          )
          .map((item) => ({
            id: typeof item.id === "string" ? item.id : item.slug,
            slug: item.slug,
            name: item.name,
          }))
      : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function toggleFavoriteShop(shop: FavoriteShop) {
  const current = read();
  const saved = current.some((item) => item.slug === shop.slug);
  const next = saved
    ? current.filter((item) => item.slug !== shop.slug)
    : [{ id: shop.id, slug: shop.slug, name: shop.name }, ...current];
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked; keep the in-memory list */
  }
  notify();
}

export function useFavoriteShops() {
  const shops = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    shops,
    isFavorite: (slug: string) => shops.some((item) => item.slug === slug),
    toggle: toggleFavoriteShop,
  };
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    cache = null;
    notify();
  });
}
