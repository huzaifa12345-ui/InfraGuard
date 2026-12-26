import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";

export interface CtaSectionProps {
  title: string;
  description: string;
  primaryLabel: string;
  primaryTo: string;
  secondaryLabel?: string;
  secondaryTo?: string;
}

export function CtaSection({
  title,
  description,
  primaryLabel,
  primaryTo,
  secondaryLabel,
  secondaryTo,
}: CtaSectionProps) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-col items-start justify-between gap-6 rounded-xl bg-navy px-6 py-8 text-white shadow-civic-md sm:px-10 md:flex-row md:items-center">
        <div className="max-w-xl space-y-2">
          <h2 className="font-heading text-2xl font-bold text-white">{title}</h2>
          <p className="text-sm leading-relaxed text-white/80">{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Button size="lg" asChild>
            <Link to={primaryTo}>
              {primaryLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          {secondaryLabel && secondaryTo && (
            <Button
              size="lg"
              variant="outline"
              asChild
              className="border-white/25 bg-transparent text-white hover:bg-white/10"
            >
              <Link to={secondaryTo}>{secondaryLabel}</Link>
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
