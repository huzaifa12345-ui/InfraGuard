import { useEffect, useRef } from "react";
import { registerScrollStagger } from "@/utils/animations";

export interface TimelineStep {
  stepNumber: string;
  title: string;
  description: string;
}

export function ProcessTimeline({
  title,
  subtitle,
  steps,
}: {
  title: string;
  subtitle: string;
  steps: TimelineStep[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return registerScrollStagger(containerRef.current, "[data-timeline-item]");
  }, []);

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-8 max-w-2xl space-y-2">
        <h2 className="text-2xl font-bold text-navy">{title}</h2>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>

      <div ref={containerRef} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => (
          <div
            key={step.stepNumber}
            data-timeline-item
            className="rounded-lg border bg-card p-5 shadow-civic"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-navy font-heading text-xs font-bold text-amber-civic">
              {step.stepNumber}
            </span>
            <h3 className="mt-4 text-base font-semibold text-navy">{step.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {step.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
