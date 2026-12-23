/** localStorage can be blocked; the site must still work, and then forgets things when the page closes. */
export function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* blocked or full */
  }
}

/** One saved value that React can follow with `useSyncExternalStore`. `parse` must cope with missing and broken data. */
export function savedStore<T extends object>(key: string, parse: (raw: string | null) => T) {
  let current: T | null = null;
  const listeners = new Set<() => void>();

  const reload = () => {
    current = null;
    listeners.forEach((l) => l());
  };

  return {
    get: (): T => (current ??= parse(read(key))),
    set(value: T) {
      current = value;
      save(key, JSON.stringify(value));
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      if (listeners.size === 0) {
        window.addEventListener("storage", reload); // changed in another tab
        window.addEventListener("pageshow", reload); // the Back button can bring back an old copy of the page
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        window.removeEventListener("storage", reload);
        window.removeEventListener("pageshow", reload);
      };
    },
  };
}
