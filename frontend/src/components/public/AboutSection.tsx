import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui";

const PILLARS = [
  "Replaces disconnected phone calls and paper logs with one structured digital workflow.",
  "Gives every citizen a traceable complaint reference from initial submission to verified repair.",
  "Equips supervisors and field workers with shared location data, photo context, and audit trails.",
  "Independent civic-tech platform designed to support transparent municipal maintenance operations.",
];

export function AboutSection({ showMoreLink = true }: { showMoreLink?: boolean }) {
  return (
    <section id="about" className="border-y border-border bg-card py-14 sm:py-16">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            About InfraGuard
          </p>
          <h2 className="text-2xl font-bold text-navy sm:text-3xl">
            Closing the gap between reporting a problem and seeing it fixed
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Everyday road potholes and blocked storm drains often go unresolved—not because nobody
            noticed them, but because reports get lost between channels with no shared record of
            who is responsible or whether a repair actually happened.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            InfraGuard brings citizens, administrators, and field maintenance workers onto a single
            centralized database. Note: InfraGuard is an independent civic technology project and is
            not claiming official affiliation with any government authority unless formally deployed
            by one.
          </p>
          {showMoreLink && (
            <div className="pt-2">
              <Button variant="outline" asChild>
                <Link to="/about">
                  Read More About InfraGuard
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-background p-6 shadow-civic lg:col-span-6">
          <h3 className="text-base font-semibold text-navy">
            How centralized complaint management improves accountability
          </h3>
          <ul className="mt-4 space-y-3 text-sm text-charcoal">
            {PILLARS.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
