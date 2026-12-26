import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { SectionReveal } from "@/components/common/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export interface HeroSectionProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  primaryCta: { label: string; to: string };
  secondaryCta?: { label: string; to: string };
  aside?: ReactNode;
}

export function HeroSection({
  eyebrow,
  title,
  subtitle,
  primaryCta,
  secondaryCta,
  aside,
}: HeroSectionProps) {
  return (
    <section className="border-b border-border bg-card">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
        <SectionReveal className={aside ? "space-y-5 lg:col-span-7" : "max-w-3xl space-y-5 lg:col-span-12"}>
          <Badge variant="success" dot>
            {eyebrow}
          </Badge>
          <h1 className="text-3xl font-bold leading-tight text-navy sm:text-4xl">
            {title}
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
            {subtitle}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button size="lg" asChild>
              <Link to={primaryCta.to}>
                {primaryCta.label}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            {secondaryCta && (
              <Button size="lg" variant="outline" asChild>
                <Link to={secondaryCta.to}>{secondaryCta.label}</Link>
              </Button>
            )}
          </div>
        </SectionReveal>

        {aside && <div className="lg:col-span-5">{aside}</div>}
      </div>
    </section>
  );
}
