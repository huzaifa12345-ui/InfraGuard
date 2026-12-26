import { PageTransition } from "@/components/common/MotionPrimitives";
import { ComplaintTrackingSection } from "@/components/public";
import { PageHeader } from "@/components/ui";

export function CitizenTrackPage() {
  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Track Any Complaint"
        description="Look up the latest repair status and milestone timeline using any InfraGuard complaint ID."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Citizen", to: "/citizen" },
          { label: "Track Complaint" },
        ]}
      />
      <ComplaintTrackingSection compact />
    </PageTransition>
  );
}
