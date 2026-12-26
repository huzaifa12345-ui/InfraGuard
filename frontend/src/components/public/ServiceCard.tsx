import type { ReactNode } from "react";
import { SpotlightCard } from "@/components/common/MotionPrimitives";

export interface ServiceCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  footer?: ReactNode;
}

export function ServiceCard({ icon, title, description, footer }: ServiceCardProps) {
  return (
    <SpotlightCard className="flex h-full flex-col justify-between p-6">
      <div className="space-y-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-teal-soft text-primary">
          {icon}
        </div>
        <h3 className="text-base font-semibold text-navy">{title}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {footer && <div className="mt-5 pt-3 border-t border-border">{footer}</div>}
    </SpotlightCard>
  );
}
