import { useEffect } from "react";
import { ArrowRight, CheckCircle2, ClipboardCheck, FilePlus2, HardHat, Search } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { AnimatedCounter, PageTransition, SectionReveal } from "@/components/common/MotionPrimitives";
import {
  AboutSection,
  ComplaintTrackingSection,
  ContactSection,
  CtaSection,
  FaqAccordion,
  InfrastructureCutawaySection,
  ServicesShowcaseSection,
  SmartCityHero3D,
  WhyInfraGuardSection,
} from "@/components/public";
import { Badge, Button, Skeleton } from "@/components/ui";
import { INFRAGUARD_FAQS } from "@/data/faqItems";
import { usePublicStats } from "@/hooks/usePublicStats";
import { registerScrollStagger } from "@/utils/animations";
import { useRef } from "react";

const HOW_IT_WORKS_STAGES = [
  {
    step: "01",
    icon: FilePlus2,
    title: "Citizen reports an issue",
    description:
      "A resident submits road damage or drainage blockages with location coordinates and clear photographs.",
  },
  {
    step: "02",
    icon: ClipboardCheck,
    title: "Administrator reviews the complaint",
    description:
      "Supervisors inspect severity, check duplicate alerts, and assign an available field maintenance worker.",
  },
  {
    step: "03",
    icon: HardHat,
    title: "Worker performs assigned work",
    description:
      "The assigned crew visits the pinpointed location, completes the repair, and uploads photographic proof.",
  },
  {
    step: "04",
    icon: CheckCircle2,
    title: "Administrator verifies and closes",
    description:
      "Repair evidence is reviewed and verified before marking the complaint Resolved and notifying the citizen.",
  },
];

export function HomePage() {
  const { stats, isLoading: statsLoading, error: statsError } = usePublicStats();
  const processRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => {
    return registerScrollStagger(processRef.current, "[data-process-card]");
  }, []);

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.replace("#", "");
      window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    }
  }, [location.hash]);

  const statItems = [
    {
      label: "Total Reports",
      value: stats?.total_reports ?? 0,
      hint: "Logged in centralized database",
    },
    {
      label: "Resolved Issues",
      value: stats?.resolved_issues ?? 0,
      hint: "Verified and closed repairs",
    },
    {
      label: "Ongoing Work",
      value: stats?.ongoing_work ?? 0,
      hint: "Under review, assigned, or in progress",
    },
    {
      label: "Registered Workers",
      value: stats?.registered_workers ?? 0,
      hint: "Active field maintenance accounts",
    },
  ];

  const allStatsZero =
    stats !== null &&
    stats.total_reports === 0 &&
    stats.resolved_issues === 0 &&
    stats.ongoing_work === 0 &&
    stats.registered_workers === 0;

  return (
    <PageTransition>
      {/* 1. Hero Section with 3D Smart City */}
      <section className="border-b border-border bg-card">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
          <SectionReveal className="min-w-0 space-y-5 lg:col-span-6">
            <Badge variant="success" dot>
              Civic Road &amp; Drainage Platform
            </Badge>
            <h1 className="text-3xl font-bold leading-tight text-navy sm:text-4xl">
              Better Roads. Cleaner Drainage. Stronger Communities.
            </h1>
            <p className="text-base leading-relaxed text-muted-foreground">
              Report infrastructure problems, follow repair progress and help build better
              communities through transparent maintenance management.
            </p>
            <p className="text-sm leading-relaxed text-charcoal/85">
              InfraGuard makes it easier for citizens to report infrastructure problems, track
              maintenance progress and stay informed while administrators and maintenance workers
              coordinate repairs.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" asChild>
                <Link to="/citizen">
                  Report an Issue
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/track">
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Track Complaint
                </Link>
              </Button>
            </div>
          </SectionReveal>

          <div className="min-w-0 lg:col-span-6">
            <SmartCityHero3D />
          </div>
        </div>
      </section>

      {/* 2. Live Infrastructure Impact Statistics */}
      <section aria-label="Infrastructure impact statistics" className="border-b border-border bg-background">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Live Platform Metrics
              </p>
              <h2 className="text-xl font-bold text-navy">Infrastructure Impact Statistics</h2>
            </div>
            {statsError ? (
              <p className="text-xs text-muted-foreground">
                Live API metrics unavailable right now (showing 0).
              </p>
            ) : allStatsZero ? (
              <p className="text-xs text-muted-foreground">
                No complaints or worker accounts recorded yet — live counts update automatically.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Synced directly from the InfraGuard relational database.
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {statItems.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-border bg-card p-5 shadow-civic"
              >
                {statsLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-8 w-20" />
                    <Skeleton className="h-4 w-32" />
                  </div>
                ) : (
                  <>
                    <div className="font-heading text-3xl font-bold text-navy">
                      <AnimatedCounter value={item.value} />
                    </div>
                    <p className="mt-1 text-sm font-semibold text-charcoal">{item.label}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{item.hint}</p>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Services & Reportable Issues */}
      <ServicesShowcaseSection />

      {/* 4. How InfraGuard Works (4-stage animated timeline) */}
      <section id="how-it-works" className="border-t border-border bg-background py-14 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-8 max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Simple Four-Stage Workflow
            </p>
            <h2 className="text-2xl font-bold text-navy sm:text-3xl">How InfraGuard works</h2>
            <p className="text-sm text-muted-foreground">
              Understand the entire complaint-to-repair lifecycle in under a minute.
            </p>
          </div>

          <div ref={processRef} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS_STAGES.map((stage) => {
              const Icon = stage.icon;
              return (
                <div
                  key={stage.step}
                  data-process-card
                  className="relative rounded-lg border border-border bg-card p-5 shadow-civic"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-teal-soft text-primary">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-heading text-xs font-bold text-muted-foreground">
                      STEP {stage.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-navy">{stage.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {stage.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Interactive Road & Underground Drainage Cutaway */}
      <InfrastructureCutawaySection />

      {/* 6. Public Complaint Tracking Section */}
      <ComplaintTrackingSection />

      {/* 7. Why InfraGuard? */}
      <WhyInfraGuardSection />

      {/* 8. About Section */}
      <AboutSection />

      {/* 9. FAQ Accordion (All 8 Realistic Questions) */}
      <FaqAccordion title="Frequently Asked Questions" items={INFRAGUARD_FAQS} />

      {/* 10. CTA Banner */}
      <CtaSection
        title="Spotted a pothole or blocked storm drain?"
        description="Submit a location-pinned report in minutes and follow every update until repair evidence is verified."
        primaryLabel="Report an Issue"
        primaryTo="/citizen"
        secondaryLabel="Track Existing Report"
        secondaryTo="/track"
      />

      {/* 11. Contact Section with Live Backend Inquiry Form & WhatsApp */}
      <ContactSection />
    </PageTransition>
  );
}
