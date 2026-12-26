import { PageTransition } from "@/components/common/MotionPrimitives";
import { Card, CardContent, PageHeader } from "@/components/ui";

export function TermsPage() {
  return (
    <PageTransition className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <PageHeader
        title="Terms & Conditions"
        description="Guidelines for using the InfraGuard civic reporting and maintenance platform."
        breadcrumbs={[{ label: "Home", to: "/" }, { label: "Terms & Conditions" }]}
      />

      <Card className="shadow-civic">
        <CardContent className="space-y-6 p-6 text-sm leading-relaxed text-charcoal sm:p-8">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-navy">1. Acceptable Use</h2>
            <p>
              InfraGuard is intended for reporting genuine road damage, drainage obstructions, and
              related public infrastructure hazards. Submitting false, abusive, or intentionally
              misleading reports is prohibited.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-navy">2. Independent Platform Notice</h2>
            <p>
              InfraGuard is a civic infrastructure management software platform. Unless explicitly
              announced for a specific municipality, use of this platform does not imply official
              government endorsement or guaranteed emergency response times.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-navy">3. Emergency Hazards</h2>
            <p>
              For life-threatening emergencies, active electrical hazards, or severe flash flooding,
              please contact local emergency services immediately in addition to logging a report.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-navy">4. Uploaded Photographs</h2>
            <p>
              Users should only upload photographs relevant to the reported infrastructure issue and
              avoid capturing identifiable private individuals or sensitive personal information.
            </p>
          </section>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
