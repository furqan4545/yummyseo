import { useEffect, useState } from "react";

/**
 * State for a button that sends the whole page somewhere else (Google
 * sign-in, Stripe Checkout): set while the browser leaves, and back to `idle`
 * when the page comes back without having gone. Back from Google restores the
 * page from the back/forward cache, spinner and all (`pageshow` with
 * `persisted`); a page shown again that never left (the person switched tabs
 * while a redirect stalled) gets its button back too.
 */
export function useRedirectPending<T>(idle: T) {
  const [value, setValue] = useState<T>(idle);
  const pending = value !== idle;
  useEffect(() => {
    if (!pending) return;
    let left = false;
    const reset = () => setValue(idle);
    const onPageHide = () => {
      left = true;
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && !left) reset();
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [pending, idle]);
  return [value, setValue] as const;
}
