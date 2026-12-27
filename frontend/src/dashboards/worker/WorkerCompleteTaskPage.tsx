import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Camera, CheckCircle2, Trash2, UploadCloud } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { AuthorizedImage } from "@/components/common/AuthorizedImage";
import { CameraCaptureModal } from "@/components/common/CameraCaptureModal";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmationDialog,
  ErrorState,
  FieldWrapper,
  ProgressBar,
  Skeleton,
  Textarea,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  fetchWorkerAssignmentDetail,
  submitWorkerRepairEvidence,
  type WorkerAssignmentDetail,
} from "@/services/workerService";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

export function WorkerCompleteTaskPage() {
  const { assignmentId } = useParams();
  const numericId = Number(assignmentId);
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mobileCameraRef = useRef<HTMLInputElement>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  const [detail, setDetail] = useState<WorkerAssignmentDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [workPerformed, setWorkPerformed] = useState("");
  const [notes, setNotes] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    if (!numericId) return;
    setIsLoading(true);
    fetchWorkerAssignmentDetail(numericId)
      .then((d) => setDetail(d))
      .catch((err) => setError(extractApiErrorMessage(err)))
      .finally(() => setIsLoading(false));
  }, [numericId]);

  const previews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files],
  );

  useEffect(() => {
    return () => previews.forEach((p) => URL.revokeObjectURL(p.url));
  }, [previews]);

  const handleFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const valid: File[] = [];
    for (const f of Array.from(incoming)) {
      if (!ALLOWED_MIME.has(f.type)) {
        setFormError(`"${f.name}" must be JPG, PNG, or WEBP.`);
        continue;
      }
      if (f.size > 10 * 1024 * 1024) {
        setFormError(`"${f.name}" exceeds 10 MB.`);
        continue;
      }
      valid.push(f);
    }
    if (valid.length) {
      setFormError(null);
      setFiles((prev) => [...prev, ...valid].slice(0, 5));
    }
  };

  const handleOpenConfirm = () => {
    const combinedNotes = [workPerformed.trim(), notes.trim()].filter(Boolean).join(" — ");
    if (combinedNotes.length < 5) {
      setFormError("Please describe the repair work performed (at least 5 characters).");
      return;
    }
    if (files.length === 0) {
      setFormError("At least one after-repair photograph is required for verification.");
      return;
    }
    setFormError(null);
    setConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    if (!detail || submitting) return;
    setSubmitting(true);
    setUploadPercent(15);
    const combinedNotes = [workPerformed.trim(), notes.trim()].filter(Boolean).join(" — ");
    try {
      await submitWorkerRepairEvidence(detail.id, combinedNotes, files, (pct) =>
        setUploadPercent(pct),
      );
      setSubmittedOk(true);
      pushToast({
        title: "Repair Evidence Submitted",
        description: "Complaint moved to Work Submitted for administrator verification.",
        tone: "success",
      });
    } catch (err) {
      setFormError(extractApiErrorMessage(err));
      setUploadPercent(0);
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error || !detail || !detail.complaint) {
    return <ErrorState title="Could not load task" message={error ?? "Task not found."} />;
  }

  if (submittedOk) {
    return (
      <PageTransition>
        <Card className="mx-auto max-w-lg text-center shadow-civic-md">
          <CardHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-teal-soft text-primary">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <CardTitle>Submitted for Verification</CardTitle>
            <CardDescription>
              {detail.complaint.complaint_code} is now marked <strong>Work Submitted</strong>. An
              administrator will review your completion photographs before closing the complaint.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link to="/worker">Back to Overview</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to={`/worker/tasks/${detail.id}`}>View Task Detail</Link>
            </Button>
          </CardContent>
        </Card>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="space-y-5">
      <Button variant="ghost" size="sm" asChild>
        <Link to={`/worker/tasks/${detail.id}`}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to {detail.complaint.complaint_code}
        </Link>
      </Button>

      <div>
        <h1 className="text-xl font-bold text-navy">Submit Repair Completion Evidence</h1>
        <p className="text-sm text-muted-foreground">
          {detail.complaint.complaint_code} &middot; {detail.complaint.title}
        </p>
      </div>

      {/* Original photo reference so worker captures a clear comparison shot */}
      {detail.complaint_images && detail.complaint_images.length > 0 && (
        <Card className="shadow-civic">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Before-Repair Reference Photo</CardTitle>
            <CardDescription className="text-xs">
              Capture your after-repair photograph from a similar angle for quick admin verification.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AuthorizedImage
              downloadUrl={detail.complaint_images[0].download_url}
              alt="Original reported condition"
              className="h-40 w-full max-w-sm border"
            />
          </CardContent>
        </Card>
      )}

      <Card className="shadow-civic">
        <CardContent className="space-y-5 p-5">
          {formError && <ErrorState title="Submission check" message={formError} />}

          <FieldWrapper id="work-performed" label="Repair Description & Work Performed" required>
            <Textarea
              id="work-performed"
              rows={3}
              value={workPerformed}
              onChange={(e) => setWorkPerformed(e.target.value)}
              placeholder="e.g., Cleared storm drain silt, replaced broken concrete grate, compacted surrounding asphalt..."
            />
          </FieldWrapper>

          <FieldWrapper id="work-notes" label="Additional Completion Notes (Optional)">
            <Textarea
              id="work-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Materials used, site conditions, or follow-up observations..."
            />
          </FieldWrapper>

          <div className="space-y-3">
            <label className="block text-sm font-medium text-navy">
              After-Repair Photographs <span className="text-destructive">*</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCameraModalOpen(true)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-primary/40 bg-teal-soft/35 px-4 py-6 text-center transition-colors hover:border-primary hover:bg-teal-soft/60"
              >
                <Camera className="h-7 w-7 text-primary" aria-hidden="true" />
                <p className="text-sm font-semibold text-navy">Capture Live Photo</p>
                <p className="text-xs text-muted-foreground">Use camera right on site</p>
              </button>

              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFiles(e.dataTransfer.files);
                }}
                className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-input bg-background/60 px-4 py-6 text-center hover:border-primary"
              >
                <UploadCloud className="h-7 w-7 text-primary" aria-hidden="true" />
                <p className="text-sm font-semibold text-navy">Upload from Device</p>
                <p className="text-xs text-muted-foreground">JPG, PNG, or WEBP &middot; Max 10 MB</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="sr-only"
                  onChange={(e) => handleFiles(e.target.files)}
                />
                <input
                  ref={mobileCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => handleFiles(e.target.files)}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => mobileCameraRef.current?.click()}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Open Native Phone Camera
              </Button>
            </div>

            {previews.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {previews.map((item, idx) => (
                  <div key={`${item.file.name}-${idx}`} className="overflow-hidden rounded-lg border bg-card">
                    <img src={item.url} alt={item.file.name} className="h-36 w-full object-cover" />
                    <div className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="truncate font-medium text-navy">{item.file.name}</span>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${item.file.name}`}
                        className="rounded p-1 text-muted-foreground hover:bg-danger-soft hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {submitting && uploadPercent > 0 && (
            <ProgressBar value={uploadPercent} label="Uploading completion evidence..." />
          )}

          <Button
            type="button"
            size="lg"
            className="w-full"
            isLoading={submitting}
            onClick={handleOpenConfirm}
          >
            Review &amp; Submit for Verification
          </Button>
        </CardContent>
      </Card>

      <ConfirmationDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void handleConfirmSubmit()}
        title={`Submit Repair Evidence for ${detail.complaint.complaint_code}?`}
        description={`You are uploading ${files.length} after-repair photograph(s). Status will change to Work Submitted for administrator verification (only an admin can mark the complaint Resolved).`}
        confirmLabel="Confirm & Submit"
      />

      <CameraCaptureModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={(capturedFile) => setFiles((prev) => [...prev, capturedFile].slice(0, 5))}
        title="Capture After-Repair Evidence"
      />
    </PageTransition>
  );
}
