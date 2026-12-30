import { useEffect, useRef, type ReactNode } from "react";

/** Keep content visible by default; motion only enhances sections as they enter view. */
export default function LandingSurface({ children }: { children: ReactNode }) {
  const surface = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (
      !surface.current ||
      !window.IntersectionObserver ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-motion-visible", "true");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.12 },
    );
    surface.current
      .querySelectorAll("[data-landing-reveal]")
      .forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={surface} className="landing-surface flex min-h-svh flex-col">
      {children}
    </div>
  );
}
