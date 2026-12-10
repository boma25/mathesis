export const TURN_MS = 260;
export const TURN_EASE = "cubic-bezier(.2,.8,.2,1)";
/** px per ms: a flick faster than this turns the page even if it was short */
export const FLICK_SPEED = 0.4;

export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Sets transform/opacity with an optional transition and resolves when it is done. */
export function slide(el: HTMLElement, transform: string, opacity: string, ms: number): Promise<void> {
  el.style.transition = ms ? `transform ${ms}ms ${TURN_EASE}, opacity ${ms}ms ${TURN_EASE}` : "none";
  el.style.transform = transform;
  el.style.opacity = opacity;
  if (!ms) {
    void el.offsetWidth; // commit the jump before the next transition starts
    return Promise.resolve();
  }
  return new Promise((r) => setTimeout(r, ms));
}
