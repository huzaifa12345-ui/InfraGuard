import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";
import civicInfraImg from "@/assets/images/service-civic-infra.jpg";
import drainageImg from "@/assets/images/service-drainage.jpg";
import roadRepairImg from "@/assets/images/service-road-repair.jpg";
import { SpotlightCard } from "@/components/common/MotionPrimitives";
import { Button } from "@/components/ui";

const SERVICE_CATEGORIES = [
  {
    id: "road-repair",
    title: "Road Repair",
    image: roadRepairImg,
    imageAlt: "Municipal maintenance crew inspecting and repairing an asphalt pothole on a city street",
    summary:
      "Report surface hazards that slow traffic, damage vehicles, or create safety risks for pedestrians and commuters.",
    issues: ["Potholes", "Broken roads", "Road cracks", "Damaged road surfaces"],
    ctaLabel: "Report Road Damage",
  },
  {
    id: "drainage",
    title: "Drainage",
    image: drainageImg,
    imageAlt: "Maintenance workers clearing a roadside storm drain grate after rainfall",
    summary:
      "Alert maintenance teams to clogged storm lines and standing rainwater before it causes flooding or erodes nearby pavement.",
    issues: [
      "Blocked drainage",
      "Waterlogging",
      "Overflowing drains",
      "Broken drainage covers",
    ],
    ctaLabel: "Report Drainage Issue",
  },
  {
    id: "other-infrastructure",
    title: "Other Infrastructure Problems",
    image: civicInfraImg,
    imageAlt: "Infrastructure inspector checking a street curb, manhole cover, and urban walkway",
    summary:
      "Citizens can also report broken manholes, damaged curbs, sinking shoulders, or uncategorized street hazards. Administrators review each report, assess severity, and route it to the right field crew.",
    issues: [
      "Broken or missing manhole covers",
      "Sinking road shoulders & curbs",
      "Stormwater grate obstructions",
      "Other public street hazards",
    ],
    ctaLabel: "Submit Infrastructure Report",
  },
];

export function ServicesShowcaseSection() {
  return (
    <section id="services" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <div className="mb-8 max-w-2xl space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Services &amp; Reportable Issues
        </p>
        <h2 className="text-2xl font-bold text-navy sm:text-3xl">
          What you can report through InfraGuard
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Choose the category that best matches the problem. Every report is logged with coordinates,
          photos, and a unique tracking ID.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {SERVICE_CATEGORIES.map((service) => (
          <SpotlightCard key={service.id} className="flex h-full flex-col">
            <div className="aspect-[4/3] w-full overflow-hidden border-b border-border bg-muted">
              <img
                src={service.image}
                alt={service.imageAlt}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
              />
            </div>
            <div className="flex flex-1 flex-col justify-between p-6">
              <div className="space-y-3">
                <h3 className="text-lg font-semibold text-navy">{service.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{service.summary}</p>
                <ul className="space-y-1.5 pt-1 text-sm text-charcoal">
                  {service.issues.map((issue) => (
                    <li key={issue} className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>{issue}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-4 border-t border-border">
                <Button variant="outline" className="w-full justify-between" asChild>
                  <Link to="/citizen">
                    <span>{service.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>
          </SpotlightCard>
        ))}
      </div>
    </section>
  );
}
