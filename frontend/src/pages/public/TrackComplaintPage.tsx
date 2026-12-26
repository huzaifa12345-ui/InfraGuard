import { PageTransition } from "@/components/common/MotionPrimitives";
import { ComplaintTrackingSection, CtaSection } from "@/components/public";
import { PageHeader } from "@/components/ui";

export function TrackComplaintPage() {
  return (
    <PageTransition>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <PageHeader
          title="Track Your Complaint"
          description="Check the live status and maintenance progress of any InfraGuard report using its unique complaint code."
          breadcrumbs={[{ label: "Home", to: "/" }, { label: "Track Complaint" }]}
        />
        <ComplaintTrackingSection compact />
      </div>

      <CtaSection
        title="Need to report a new road or drainage issue?"
        description="Submit a new report with photos and exact map location to receive an instant tracking ID."
        primaryLabel="Report an Issue"
        primaryTo="/citizen"
        secondaryLabel="Read FAQ"
        secondaryTo="/faq"
      />
    </PageTransition>
  );
}
