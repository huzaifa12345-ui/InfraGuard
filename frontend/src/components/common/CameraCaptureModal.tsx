import { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui";

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  title?: string;
}

/**
 * Live WebRTC camera modal (rear camera preferred on mobile, webcam on desktop)
 * with graceful error messaging when permissions or camera hardware are unavailable.
 */
export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  title = "Capture Issue Photograph",
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setReady(false);
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Live camera preview is unavailable in this browser. Use the 'Take Photo (Mobile)' or 'Browse Files' button instead.",
      );
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError(
            "Camera permission was denied or no camera was detected. Please allow camera access or upload an image from your device.",
          );
        }
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode]);

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !ready) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera-capture-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        onCapture(file);
        onClose();
      },
      "image/jpeg",
      0.88,
    );
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-border bg-card shadow-civic-lg">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm font-bold text-navy">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-navy"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4">
          {cameraError ? (
            <div className="rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-charcoal">
              {cameraError}
            </div>
          ) : (
            <div className="relative aspect-video overflow-hidden rounded-lg bg-navy">
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full object-cover"
              />
              {!ready && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-white/80">
                  Starting camera...
                </div>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))}
              disabled={Boolean(cameraError)}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Flip Camera
            </Button>

            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="button" size="sm" onClick={handleSnap} disabled={!ready}>
                <Camera className="h-4 w-4" aria-hidden="true" />
                Capture Photo
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
