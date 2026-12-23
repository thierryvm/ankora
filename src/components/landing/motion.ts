import { useEffect, useRef, type RefObject } from "react";

export const SPRING = "cubic-bezier(.2,1.25,.35,1)";

export const wantsStillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Plays an animation once, when its element comes into view. `isCurrent` turns false when the
 * element leaves the page. Nothing runs with "reduce motion": the page already shows the end state.
 */
export function usePlayOnView<T extends HTMLElement>(
  play: (element: T, isCurrent: () => boolean) => Promise<void>,
): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || wantsStillness()) return;
    let current = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void play(element, () => current);
      },
      { threshold: 0.25 },
    );
    observer.observe(element);
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [play]);
  return ref;
}

/** Elements marked `data-reveal` below the first screen rise once when they come into view. */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!root.current || wantsStillness()) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting || !(target instanceof HTMLElement)) continue;
          observer.unobserve(target);
          target.dataset.reveal = "shown";
        }
      },
      { threshold: 0.1 },
    );
    const below = [...root.current.querySelectorAll<HTMLElement>("[data-reveal]")].filter(
      (element) => element.getBoundingClientRect().top > window.innerHeight,
    );
    for (const element of below) {
      const rank = [...(element.parentElement?.children ?? [])].indexOf(element);
      element.style.setProperty("--d", `${Math.min(rank, 4) * 0.09}s`);
      element.dataset.reveal = "waiting";
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
      for (const element of below) element.dataset.reveal = "";
    };
  }, [root]);
}
