import { AnimatedCounter } from "@/components/common/MotionPrimitives";

export interface StatItem {
  label: string;
  value: number;
  suffix?: string;
  hint?: string;
}

export function StatisticsSection({ items }: { items: StatItem[] }) {
  return (
    <section aria-label="Platform statistics" className="border-y border-border bg-card">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        {items.map((item) => (
          <div key={item.label} className="space-y-1 border-l-2 border-primary/30 pl-4">
            <div className="font-heading text-2xl font-bold text-navy sm:text-3xl">
              <AnimatedCounter value={item.value} suffix={item.suffix} />
            </div>
            <p className="text-sm font-medium text-charcoal">{item.label}</p>
            {item.hint && <p className="text-xs text-muted-foreground">{item.hint}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}
