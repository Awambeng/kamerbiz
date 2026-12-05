import { flushSync } from "react-dom";

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
};

/**
 * Runs a React state update inside a view transition when the browser supports
 * it. The DOM is flushed synchronously so the transition captures the finished
 * frame instead of the previous one. Browsers without support, or users who
 * prefer reduced motion, simply get the state update without animation.
 */
export function updateWithViewTransition(update: () => void) {
  if (typeof document === "undefined" || typeof window === "undefined") {
    update();
    return;
  }

  const doc = document as DocumentWithViewTransition;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  if (!doc.startViewTransition || reducedMotion) {
    update();
    return;
  }

  doc.startViewTransition(() => {
    flushSync(update);
  });
}
