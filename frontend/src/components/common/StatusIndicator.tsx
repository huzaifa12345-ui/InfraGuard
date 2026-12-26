import { cn } from "@/utils/cn";

interface StatusIndicatorProps {
  healthy: boolean;
  label: string;
}

export function StatusIndicator({ healthy, label }: StatusIndicatorProps) {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium">
      <span
        className={cn(
          "h-2.5 w-2.5 rounded-full",
          healthy ? "bg-emerald-500" : "bg-red-500",
        )}
      />
      {label}
    </span>
  );
}
