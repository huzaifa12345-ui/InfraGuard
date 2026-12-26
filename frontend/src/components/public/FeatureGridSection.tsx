import type { ReactNode } from "react";
import { ServiceCard } from "@/components/public/ServiceCard";

export interface FeatureItem {
  title: string;
  description: string;
  icon: ReactNode;
  footer?: ReactNode;
}

export function FeatureGridSection({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: FeatureItem[];
}) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-8 max-w-2xl space-y-2">
        <h2 className="text-2xl font-bold text-navy">{title}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {items.map((item) => (
          <ServiceCard
            key={item.title}
            icon={item.icon}
            title={item.title}
            description={item.description}
            footer={item.footer}
          />
        ))}
      </div>
    </section>
  );
}
