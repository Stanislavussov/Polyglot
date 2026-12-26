/** Something of today kept on this device: tomorrow it is as if it had never been. */
export function keptToday<T>(key: string): { read: () => T | null; write: (value: T | null) => void } {
  const today = () => new Date().toDateString();
  return {
    read() {
      try {
        const kept = JSON.parse(localStorage.getItem(key) ?? "null") as { day: string; value: T } | null;
        return kept?.day === today() ? kept.value : null;
      } catch {
        return null;
      }
    },
    write(value) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify({ day: today(), value }));
      } catch {
        // Storage off or full: it lives as long as the page.
      }
    },
  };
}
