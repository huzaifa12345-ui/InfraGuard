import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { cn } from "@/utils/cn";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const TONE_STYLES: Record<ToastTone, { border: string; icon: ReactNode }> = {
  success: {
    border: "border-l-4 border-l-primary",
    icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />,
  },
  error: {
    border: "border-l-4 border-l-destructive",
    icon: <AlertCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />,
  },
  warning: {
    border: "border-l-4 border-l-amber-civic",
    icon: <TriangleAlert className="h-4 w-4 shrink-0 text-amber-dark" aria-hidden="true" />,
  },
  info: {
    border: "border-l-4 border-l-navy",
    icon: <Info className="h-4 w-4 shrink-0 text-navy" aria-hidden="true" />,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => dismiss(id), 4500);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      >
        <AnimatePresence>
          {toasts.map((toast) => {
            const style = TONE_STYLES[toast.tone];
            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.18 }}
                role="status"
                className={cn(
                  "pointer-events-auto flex items-start gap-3 rounded-lg border bg-card p-3.5 shadow-civic-md",
                  style.border,
                )}
              >
                <div className="mt-0.5">{style.icon}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-navy">{toast.title}</p>
                  {toast.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{toast.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-navy"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider.");
  return ctx;
}
