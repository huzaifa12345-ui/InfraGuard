import { useEffect, useRef, useState } from "react";
import { Droplets, Hammer, Layers, ShieldAlert, Waves } from "lucide-react";
import cutawayImg from "@/assets/images/road-drainage-cutaway.jpg";
import { registerScrollStagger } from "@/utils/animations";
import { cn } from "@/utils/cn";

const INFRA_LAYERS = [
  {
    id: "surface",
    label: "Road Surface & Asphalt",
    icon: Layers,
    summary:
      "The wearing course carries daily vehicle load and channels rainwater toward curbside storm grates.",
    badge: "Surface Layer",
  },
  {
    id: "damage",
    label: "Damaged Road Area",
    icon: ShieldAlert,
    summary:
      "Cracks and potholes allow water to infiltrate the sub-base, accelerating structural road failure if unreported.",
    badge: "Citizen Report Trigger",
  },
  {
    id: "pipe",
    label: "Underground Drainage Pipe",
    icon: Waves,
    summary:
      "Subsurface concrete conduits carry runoff away from residential streets and prevent roadbed saturation.",
    badge: "Subsurface Utility",
  },
  {
    id: "flow",
    label: "Stormwater Flow",
    icon: Droplets,
    summary:
      "Blocked grates or silt buildup cause street waterlogging, which rapidly weakens asphalt layers above.",
    badge: "Drainage Health",
  },
  {
    id: "repair",
    label: "Field Maintenance Repair",
    icon: Hammer,
    summary:
      "Assigned crews clear drainage lines, stabilize the base, patch asphalt, and submit photo evidence for verification.",
    badge: "Verified Resolution",
  },
] as const;

export function InfrastructureCutawaySection() {
  const [activeLayerId, setActiveLayerId] = useState<string>(INFRA_LAYERS[0].id);
  const stepsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return registerScrollStagger(stepsRef.current, "[data-cutaway-step]");
  }, []);

  const activeLayer = INFRA_LAYERS.find((l) => l.id === activeLayerId) ?? INFRA_LAYERS[0];

  return (
    <section
      id="infrastructure-cutaway"
      className="border-y border-border bg-card py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-8 max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Surface &amp; Subsurface Connection
          </p>
          <h2 className="text-2xl font-bold text-navy sm:text-3xl">
            Why road health depends on underground drainage
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Explore each layer of urban street infrastructure to see how blocked drains lead to
            road damage — and why InfraGuard manages both together.
          </p>
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-border bg-background shadow-civic-md">
              <img
                src={cutawayImg}
                alt="3D architectural cross-section cutaway showing asphalt road surface, pothole maintenance, soil layers, and underground stormwater drainage pipe"
                loading="lazy"
                className="aspect-[16/10] w-full object-cover"
              />
              <div className="border-t border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-navy">{activeLayer.label}</span>
                  <span className="rounded-full bg-teal-soft px-2.5 py-0.5 text-xs font-medium text-primary">
                    {activeLayer.badge}
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {activeLayer.summary}
                </p>
              </div>
            </div>
          </div>

          <div ref={stepsRef} className="space-y-2.5 lg:col-span-5">
            {INFRA_LAYERS.map((layer, idx) => {
              const Icon = layer.icon;
              const isActive = layer.id === activeLayerId;
              return (
                <button
                  key={layer.id}
                  type="button"
                  data-cutaway-step
                  onClick={() => setActiveLayerId(layer.id)}
                  aria-pressed={isActive}
                  className={cn(
                    "flex w-full items-start gap-3.5 rounded-lg border p-4 text-left transition-all",
                    isActive
                      ? "border-primary bg-teal-soft/50 shadow-civic"
                      : "border-border bg-background/60 hover:border-primary/40 hover:bg-card",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-xs font-bold",
                      isActive ? "bg-primary text-white" : "bg-navy/10 text-navy",
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">
                        0{idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-navy">{layer.label}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {layer.summary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
