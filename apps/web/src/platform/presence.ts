import type { Presence } from "../client/ports";

export const presence: Presence = {
  here: () => document.visibilityState === "visible",
  follow(listener) {
    const onChange = () => listener(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  },
  onReturn(listener) {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) listener();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  },
};
