import { PageTransition } from "@/components/common/MotionPrimitives";
import { Card, CardContent, PageHeader } from "@/components/ui";

export function PrivacyPolicyPage() {
  return (
    <PageTransition className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <PageHeader
        title="Privacy Policy"
        description="How InfraGuard collects, protects, and limits visibility of citizen information."
        breadcrumbs={[{ label: "Home", to: "/" }, { label: "Privacy Policy" }]}
      />

      <Card className="shadow-civic">
        <CardContent className="space-y-6 p-6 text-sm leading-relaxed text-charcoal sm:p-8">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-navy">1. Information We Collect</h2>
            <p>
              When you register or submit an infrastructure report, InfraGuard stores your account
              name, email address, optional phone number, issue description, uploaded site photos,
              and the coordinates or street address of the reported road or drainage problem.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-navy">2. Public Tracking Privacy</h2>
            <p>
              Public complaint tracking lookups only display non-personal progress information:
              complaint ID, issue category, submission date, coarse zone, current status, and
              timestamped status updates. Citizen names, emails, and phone numbers are never shown
              on public tracking pages.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-navy">3. Location Data</h2>
            <p>
              Automatic GPS sharing is optional. Citizens may choose to place a pin manually on the
              map or provide a written address instead of granting browser geolocation permission.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-navy">4. Data Security &amp; Auditability</h2>
            <p>
              Passwords are stored using strong cryptographic hashing (Werkzeug), and operational
              actions are logged in an internal audit trail to protect record integrity.
            </p>
          </section>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
