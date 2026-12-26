import {
  BellRing,
  Camera,
  CopyCheck,
  Database,
  HardHat,
  Lock,
  MapPin,
} from "lucide-react";

const BENEFITS = [
  {
    icon: MapPin,
    title: "Location-Based Reporting",
    description:
      "Pin exact road or drainage coordinates automatically or manually so field crews reach the right spot without guesswork.",
  },
  {
    icon: Lock,
    title: "Secure Complaint Management",
    description:
      "Role-based access ensures citizen personal contact details remain private while public progress stays transparent.",
  },
  {
    icon: CopyCheck,
    title: "Duplicate Complaint Prevention",
    description:
      "Geospatial proximity and text-similarity checks flag overlapping reports so maintenance crews are never dispatched twice.",
  },
  {
    icon: BellRing,
    title: "Transparent Maintenance Updates",
    description:
      "Every status change—from triage to dispatch to verification—is timestamped in a clear lifecycle timeline.",
  },
  {
    icon: HardHat,
    title: "Worker Coordination",
    description:
      "Administrators assign tasks based on worker availability, workload capacity, and service zone.",
  },
  {
    icon: Camera,
    title: "Verified Repair Evidence",
    description:
      "Workers upload post-repair photographs from the site before an administrator can approve and close a complaint.",
  },
  {
    icon: Database,
    title: "Centralized Records",
    description:
      "One relational database powers citizens, supervisors, analytics, and downloadable PDF reports with a full audit log.",
  },
];

export function WhyInfraGuardSection() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <div className="mb-8 max-w-2xl space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Why InfraGuard?
        </p>
        <h2 className="text-2xl font-bold text-navy sm:text-3xl">
          Practical civic infrastructure management, built for accountability
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Every feature is designed to turn scattered neighborhood complaints into structured,
          verifiable maintenance work.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {BENEFITS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-lg border border-border bg-card p-5 shadow-civic transition-shadow hover:shadow-civic-md"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-teal-soft text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-navy">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
