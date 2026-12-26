import { PageTransition } from "@/components/common/MotionPrimitives";
import { AboutSection, CtaSection, WhyInfraGuardSection } from "@/components/public";
import { PageHeader } from "@/components/ui";

export function AboutPage() {
  return (
    <PageTransition>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <PageHeader
          title="About InfraGuard"
          description="Better Roads. Cleaner Drainage. Stronger Communities. Learn how InfraGuard brings structure and accountability to road and drainage maintenance."
          breadcrumbs={[{ label: "Home", to: "/" }, { label: "About" }]}
        />
      </div>
      <AboutSection showMoreLink={false} />
      <WhyInfraGuardSection />
      <CtaSection
        title="Ready to report or track an infrastructure issue?"
        description="Use InfraGuard to log road damage or drainage blockages with verifiable updates."
        primaryLabel="Report an Issue"
        primaryTo="/citizen"
        secondaryLabel="Track Complaint"
        secondaryTo="/track"
      />
    </PageTransition>
  );
}
