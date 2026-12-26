import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/utils/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        navy: "border-transparent bg-navy text-white",
        secondary: "border-border bg-secondary text-navy",
        success: "border-teal/20 bg-teal-soft text-teal",
        warning: "border-amber-civic/30 bg-amber-soft text-amber-dark",
        destructive: "border-danger/25 bg-danger-soft text-danger",
        outline: "border-border bg-card text-charcoal",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, variant, dot = false, children, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </div>
  );
}

/** Semantic status badge mapped to InfraGuard complaint lifecycle states. */
export type ComplaintStatusKey =
  | "pending"
  | "approved"
  | "assigned"
  | "in_progress"
  | "work_submitted"
  | "returned_for_correction"
  | "resolved"
  | "rejected"
  | "submitted"
  | "under_review"
  | "repair_submitted"
  | "verified";

const STATUS_META: Record<
  ComplaintStatusKey,
  { label: string; variant: BadgeProps["variant"] }
> = {
  pending: { label: "Pending", variant: "secondary" },
  approved: { label: "Approved", variant: "outline" },
  assigned: { label: "Assigned", variant: "navy" },
  in_progress: { label: "In Progress", variant: "warning" },
  work_submitted: { label: "Work Submitted", variant: "warning" },
  returned_for_correction: { label: "Returned for Correction", variant: "destructive" },
  resolved: { label: "Resolved", variant: "success" },
  rejected: { label: "Rejected", variant: "destructive" },
  submitted: { label: "Submitted", variant: "secondary" },
  under_review: { label: "Under Review", variant: "outline" },
  repair_submitted: { label: "Repair Submitted", variant: "warning" },
  verified: { label: "Verified", variant: "success" },
};

export function StatusBadge({ status }: { status: ComplaintStatusKey }) {
  const meta = STATUS_META[status];
  return (
    <Badge variant={meta.variant} dot>
      {meta.label}
    </Badge>
  );
}
