/** Reusable Motion & GSAP animation presets for InfraGuard. */

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Transition, Variants } from "motion/react";

let gsapRegistered = false;

export function ensureGsapPlugins(): void {
  if (!gsapRegistered && typeof window !== "undefined") {
    gsap.registerPlugin(ScrollTrigger);
    gsapRegistered = true;
  }
}

export const civicEase: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const fastTransition: Transition = {
  duration: 0.2,
  ease: civicEase,
};

export const standardTransition: Transition = {
  duration: 0.32,
  ease: civicEase,
};

export const pageTransitionVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.24, ease: civicEase } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.16, ease: civicEase } },
};

export const sectionRevealVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.36, ease: civicEase },
  },
};

export const modalBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.16 } },
  exit: { opacity: 0, transition: { duration: 0.12 } },
};

export const modalPanelVariants: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: 6 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.2, ease: civicEase },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: 4,
    transition: { duration: 0.14, ease: civicEase },
  },
};

export const sidebarDrawerVariants: Variants = {
  hidden: { x: "-100%" },
  visible: { x: 0, transition: { duration: 0.24, ease: civicEase } },
  exit: { x: "-100%", transition: { duration: 0.18, ease: civicEase } },
};

/**
 * GSAP ScrollTrigger stagger reveal for timeline steps or structured feature grids.
 * Automatically skips animation when prefers-reduced-motion is active.
 */
export function registerScrollStagger(
  container: HTMLElement | null,
  selector: string,
): () => void {
  if (!container || typeof window === "undefined") return () => undefined;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return () => undefined;
  }

  ensureGsapPlugins();
  const ctx = gsap.context(() => {
    const items = container.querySelectorAll(selector);
    if (!items.length) return;
    gsap.fromTo(
      items,
      { autoAlpha: 0, y: 16 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.42,
        stagger: 0.08,
        ease: "power2.out",
        clearProps: "transform",
        scrollTrigger: {
          trigger: container,
          start: "top 85%",
          once: true,
        },
      },
    );
  }, container);

  return () => ctx.revert();
}
