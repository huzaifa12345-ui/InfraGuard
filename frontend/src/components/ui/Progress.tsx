import { cn } from "@/utils/cn";

export interface ProgressBarProps {
  value: number;
  label?: string;
  showValue?: boolean;
  tone?: "teal" | "amber" | "danger";
  className?: string;
}

export function ProgressBar({
  value,
  label,
  showValue = true,
  tone = "teal",
  className,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const barColor =
    tone === "amber" ? "bg-amber-civic" : tone === "danger" ? "bg-destructive" : "bg-primary";

  return (
    <div className={cn("space-y-1.5", className)}>
      {(label || showValue) && (
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-navy">{label}</span>
          {showValue && <span className="tabular-nums text-muted-foreground">{clamped}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || "Progress"}
        className="h-2 w-full overflow-hidden rounded-full bg-secondary"
      >
        <div
          className={cn("h-full rounded-full transition-all duration-300", barColor)}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
