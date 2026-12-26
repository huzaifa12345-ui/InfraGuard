import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Layers,
  Loader2,
  Move3d,
  Pause,
  Play,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import fallbackImg from "@/assets/images/smart-city-fallback.jpg";
import {
  CITY_HOTSPOTS,
  type HotspotId,
} from "@/components/public/smartCityHotspots";
import { usePrefersReducedMotion } from "@/hooks/useReducedMotion";

const LazySmartCityScene = lazy(() => import("@/components/public/SmartCityScene"));

function hasWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function StaticCityFallback() {
  return (
    <img
      src={fallbackImg}
      alt="Isometric architectural smart city model showing paved roads, drainage grates, and maintenance zones"
      loading="eager"
      className="h-full w-full object-cover"
    />
  );
}

function SceneLoadingIndicator() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-[#EDF2F0] text-navy">
      <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
      <p className="text-xs font-medium text-muted-foreground">
        Loading interactive 3D civic model...
      </p>
    </div>
  );
}

export function SmartCityHero3D() {
  const reducedMotion = usePrefersReducedMotion();
  const [canRender3D, setCanRender3D] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [autoRotate, setAutoRotate] = useState(!reducedMotion);
  const [activeHotspot, setActiveHotspot] = useState<HotspotId | null>(null);
  const [cameraCommand, setCameraCommand] = useState<{
    type: "zoom-in" | "zoom-out" | "reset";
    seq: number;
  } | null>(null);

  useEffect(() => {
    setCanRender3D(hasWebGLSupport());
  }, []);

  useEffect(() => {
    if (reducedMotion) setAutoRotate(false);
  }, [reducedMotion]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveHotspot(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const issueCameraCommand = (type: "zoom-in" | "zoom-out" | "reset") => {
    setCameraCommand((prev) => ({ type, seq: (prev?.seq ?? 0) + 1 }));
    if (type === "reset") {
      setActiveHotspot(null);
      if (!reducedMotion) setAutoRotate(true);
    }
  };

  const handleUserInteract = useCallback(() => {
    setAutoRotate(false);
  }, []);

  const handleSelectHotspot = useCallback((id: HotspotId) => {
    setAutoRotate(false);
    setActiveHotspot((prev) => (prev === id ? null : id));
  }, []);

  const handleReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  const selectedHotspotInfo = activeHotspot
    ? CITY_HOTSPOTS.find((h) => h.id === activeHotspot) ?? null
    : null;

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="relative h-[360px] w-full overflow-hidden rounded-xl border border-border bg-gradient-to-b from-[#F4F7F6] to-[#E6ECEA] shadow-civic-md sm:h-[430px] lg:h-[470px]"
    >
      {canRender3D ? (
        <CanvasErrorBoundary fallback={<StaticCityFallback />}>
          <Suspense fallback={<SceneLoadingIndicator />}>
            <LazySmartCityScene
              reducedMotion={reducedMotion}
              autoRotate={autoRotate}
              activeHotspot={activeHotspot}
              cameraCommand={cameraCommand}
              onUserInteract={handleUserInteract}
              onSelectHotspot={handleSelectHotspot}
              onReady={handleReady}
            />
          </Suspense>
        </CanvasErrorBoundary>
      ) : (
        <StaticCityFallback />
      )}

      {/* Subtle Loading Overlay until Canvas mounts */}
      {canRender3D && !sceneReady && (
        <div className="pointer-events-none absolute inset-0 z-10">
          <SceneLoadingIndicator />
        </div>
      )}

      {/* Top-Right 3D Camera Controls */}
      {canRender3D && (
        <div
          aria-label="3D view controls"
          className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-lg border border-border/80 bg-white/95 p-1 shadow-civic backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setAutoRotate((prev) => !prev)}
            aria-label={autoRotate ? "Pause rotation" : "Resume rotation"}
            title={autoRotate ? "Pause rotation" : "Auto-rotate"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-navy transition-colors hover:bg-teal-soft hover:text-primary"
          >
            {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => issueCameraCommand("zoom-in")}
            aria-label="Zoom in 3D model"
            title="Zoom in"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-navy transition-colors hover:bg-teal-soft hover:text-primary"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => issueCameraCommand("zoom-out")}
            aria-label="Zoom out 3D model"
            title="Zoom out"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-navy transition-colors hover:bg-teal-soft hover:text-primary"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => issueCameraCommand("reset")}
            aria-label="Reset 3D camera view"
            title="Reset view"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-navy transition-colors hover:bg-teal-soft hover:text-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Selected Hotspot Information Panel */}
      <AnimatePresence>
        {selectedHotspotInfo && (
          <motion.aside
            key={selectedHotspotInfo.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.18 }}
            aria-label={selectedHotspotInfo.title}
            className="absolute left-3 right-3 top-14 z-20 rounded-lg border border-primary/30 bg-card/95 p-3 shadow-civic-lg backdrop-blur-sm sm:right-auto sm:top-3 sm:w-[calc(100%-11.5rem)] sm:max-w-xs sm:p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  {selectedHotspotInfo.subtitle}
                </p>
                <h3 className="text-sm font-bold text-navy">{selectedHotspotInfo.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveHotspot(null)}
                aria-label="Close hotspot details"
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-navy"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-charcoal">
              {selectedHotspotInfo.description}
            </p>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Bottom Status & 360° Interaction Bar */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-card/95 px-3.5 py-2.5 text-xs shadow-civic backdrop-blur-sm">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 font-semibold text-navy">
            <Layers className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>Interactive 3D Civic Infrastructure</span>
          </p>
          <p className="text-[11px] text-muted-foreground">
            Roads &middot; Storm Drains &middot; Maintenance Zones
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-soft px-2.5 py-1 text-[11px] font-medium text-primary">
          <Move3d className="h-3.5 w-3.5" aria-hidden="true" />
          Drag to explore 360°
        </span>
      </div>
    </motion.div>
  );
}
