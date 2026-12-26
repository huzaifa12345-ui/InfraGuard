import { PageTransition } from "@/components/common/MotionPrimitives";
import { ContactSection } from "@/components/public";
import { PageHeader } from "@/components/ui";

export function ContactPage() {
  return (
    <PageTransition>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <PageHeader
          title="Contact InfraGuard"
          description="Reach our support desk via WhatsApp (+92 3239989100) or submit an inquiry directly through the form below."
          breadcrumbs={[{ label: "Home", to: "/" }, { label: "Contact" }]}
        />
      </div>
      <ContactSection />
    </PageTransition>
  );
}
