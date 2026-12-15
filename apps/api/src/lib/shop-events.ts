type Listener = () => void;

const listenersByShop = new Map<string, Set<Listener>>();

export function publishShopQueueUpdate(shopId: string): void {
  const listeners = listenersByShop.get(shopId);
  if (!listeners || listeners.size === 0) return;
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore individual subscriber errors so one broken stream never blocks others.
    }
  }
}

export function subscribeShopQueueUpdates(
  shopId: string,
  listener: Listener,
): () => void {
  let listeners = listenersByShop.get(shopId);
  if (!listeners) {
    listeners = new Set();
    listenersByShop.set(shopId, listeners);
  }
  listeners.add(listener);

  return () => {
    const current = listenersByShop.get(shopId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      listenersByShop.delete(shopId);
    }
  };
}
