import { useEffect, useRef, type RefObject } from "react";

export const SPRING = "cubic-bezier(.2,1.25,.35,1)";

export const wantsStillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface PlayOptions {
  /** Share of the element that must be on screen, above the bottom 15 % of the window. */
  visible: number;
  /** Play again each time the element comes back after leaving the screen. */
  replay?: boolean;
}

/**
 * Plays an animation when its element is really in front of the visitor, not merely peeking in at
 * the bottom of a tall window. `isCurrent` turns false when the element leaves the page. Nothing
 * runs with "reduce motion": the page already shows the end state.
 */
export function usePlayOnView<T extends HTMLElement>(
  play: (element: T, isCurrent: () => boolean) => void | Promise<void>,
  { visible, replay = false }: PlayOptions,
): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || wantsStillness()) return;
    let current = true;
    let ready = true;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry.isIntersecting) {
          ready ||= replay;
        } else if (ready && entry.intersectionRatio >= visible - 0.01) {
          ready = false;
          void play(element, () => current);
        }
      },
      { threshold: [0, visible], rootMargin: "0px 0px -15% 0px" },
    );
    observer.observe(element);
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [play, visible, replay]);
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
