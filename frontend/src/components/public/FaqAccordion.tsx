import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/utils/cn";

export interface FaqItem {
  question: string;
  answer: string;
}

export function FaqAccordion({
  title = "Frequently Asked Questions",
  items,
}: {
  title?: string;
  items: FaqItem[];
}) {
  const baseId = useId();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h2 className="mb-6 text-2xl font-bold text-navy">{title}</h2>
      <div className="divide-y divide-border overflow-hidden rounded-lg border bg-card shadow-civic">
        {items.map((item, idx) => {
          const isOpen = openIndex === idx;
          const btnId = `${baseId}-btn-${idx}`;
          const panelId = `${baseId}-panel-${idx}`;
          return (
            <div key={item.question}>
              <h3>
                <button
                  id={btnId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-navy hover:bg-background/60"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150",
                      isOpen && "rotate-180 text-primary",
                    )}
                    aria-hidden="true"
                  />
                </button>
              </h3>
              <div
                id={panelId}
                role="region"
                aria-labelledby={btnId}
                hidden={!isOpen}
                className="px-5 pb-4 text-sm leading-relaxed text-muted-foreground"
              >
                {item.answer}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
