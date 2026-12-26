import { useState } from "react";
import { PageTransition } from "@/components/common/MotionPrimitives";
import { CtaSection, FaqAccordion } from "@/components/public";
import { EmptyState, PageHeader, SearchInput } from "@/components/ui";
import { INFRAGUARD_FAQS } from "@/data/faqItems";

export function FaqPage() {
  const [query, setQuery] = useState("");
  const filtered = INFRAGUARD_FAQS.filter(
    (item) =>
      item.question.toLowerCase().includes(query.toLowerCase()) ||
      item.answer.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <PageTransition>
      <div className="mx-auto max-w-4xl px-4 pt-10 sm:px-6">
        <PageHeader
          title="Frequently Asked Questions"
          description="Clear answers on reporting road damage, drainage issues, location privacy, tracking IDs, and repair verification."
          breadcrumbs={[{ label: "Home", to: "/" }, { label: "FAQ" }]}
        />

        <div className="max-w-md">
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery("")}
            placeholder="Search questions (e.g., drainage, location, track)..."
            aria-label="Search frequently asked questions"
          />
        </div>
      </div>

      {filtered.length > 0 ? (
        <FaqAccordion title="" items={filtered} />
      ) : (
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
          <EmptyState
            title="No matching questions found"
            description="Try searching with a different keyword or reach out to our support team."
            actionLabel="Clear search"
            onAction={() => setQuery("")}
          />
        </div>
      )}

      <CtaSection
        title="Still have a question?"
        description="Send us a message or chat on WhatsApp for quick help with your report."
        primaryLabel="Contact Support"
        primaryTo="/contact"
        secondaryLabel="Track Complaint"
        secondaryTo="/track"
      />
    </PageTransition>
  );
}
