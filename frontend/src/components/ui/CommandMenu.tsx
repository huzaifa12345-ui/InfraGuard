import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Command, Search, X } from "lucide-react";
import { modalBackdropVariants, modalPanelVariants } from "@/utils/animations";

export interface CommandItem {
  id: string;
  label: string;
  group: string;
  icon?: ReactNode;
  onSelect: () => void;
}

export function CommandMenu({
  items,
  open,
  onOpenChange,
}: {
  items: CommandItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const filtered = items.filter(
    (item) =>
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.group.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Quick command menu"
        >
          <motion.div
            variants={modalBackdropVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={() => onOpenChange(false)}
            className="fixed inset-0 bg-navy/45"
          />
          <motion.div
            variants={modalPanelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-lg border bg-card shadow-civic-lg"
          >
            <div className="flex items-center border-b px-3.5">
              <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to portal, page, or action..."
                className="h-12 w-full bg-transparent px-3 text-sm text-charcoal outline-none placeholder:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close command menu"
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-navy"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No matching commands found.
                </p>
              ) : (
                <ul className="space-y-1">
                  {filtered.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          item.onSelect();
                          setQuery("");
                          onOpenChange(false);
                        }}
                        className="flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-sm text-charcoal transition-colors hover:bg-teal-soft hover:text-navy"
                      >
                        <span className="flex items-center gap-2.5 font-medium">
                          {item.icon ?? <Command className="h-4 w-4 text-primary" />}
                          {item.label}
                        </span>
                        <span className="text-xs text-muted-foreground">{item.group}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
