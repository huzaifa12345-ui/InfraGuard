import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  ExternalLink,
  MapPin,
  Play,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { AuthorizedImage } from "@/components/common/AuthorizedImage";
import { PageTransition } from "@/components/common/MotionPrimitives";
import { LocationPickerMap } from "@/components/maps";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmationDialog,
  ErrorState,
  Skeleton,
  StatusBadge,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  fetchWorkerAssignmentDetail,
  startWorkerAssignment,
  type WorkerAssignmentDetail,
} from "@/services/workerService";

export function WorkerTaskDetailPage() {
  const { assignmentId } = useParams();
  const numericId = Number(assignmentId);
  const { pushToast } = useToast();

  const [detail, setDetail] = useState<WorkerAssignmentDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmStartOpen, setConfirmStartOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  const load = async () => {
    if (!numericId) return;
    setIsLoading(true);
    setError(null);
    try {
      setDetail(await fetchWorkerAssignmentDetail(numericId));
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [numericId]);

  const handleStartWork = async () => {
    if (!detail || starting) return;
    setStarting(true);
    try {
      await startWorkerAssignment(detail.id);
      pushToast({
        title: "Work Started",
        description: `${detail.complaint?.complaint_code} is now In Progress.`,
        tone: "success",
      });
      await load();
    } catch (err) {
      pushToast({ title: "Could not start work", description: extractApiErrorMessage(err), tone: "error" });
    } finally {
      setStarting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !detail || !detail.complaint) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/worker/tasks">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Tasks
          </Link>
        </Button>
        <ErrorState title="Could not load task" message={error ?? "Task not found."} onRetry={() => void load()} />
      </div>
    );
  }

  const c = detail.complaint;
  const isReturned = c.status === "returned_for_correction";
  const latestReturnNote = detail.status_history
    ?.slice()
    .reverse()
    .find((h) => h.new_status === "returned_for_correction")?.remarks;

  const mapsUrl = `https://www.openstreetmap.org/?mlat=${c.latitude}&mlon=${c.longitude}#map=16/${c.latitude}/${c.longitude}`;

  return (
    <PageTransition className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/worker/tasks">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            My Tasks
          </Link>
        </Button>
        <StatusBadge status={c.status} />
      </div>

      {isReturned && (
        <div role="alert" className="rounded-lg border border-danger/40 bg-danger-soft p-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-navy">Returned for Correction</h2>
              <p className="text-sm text-charcoal">
                {latestReturnNote || "Administrator requested additional repair work or clearer photographs."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Prominent Mobile-First Primary Action Card */}
      {detail.is_active && (c.status === "assigned" || c.status === "in_progress" || isReturned) && (
        <Card className="border-primary/35 bg-teal-soft/35 shadow-civic">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-xs font-bold text-primary">{c.complaint_code}</p>
              <p className="text-sm font-semibold text-navy">
                {c.status === "assigned"
                  ? "Ready to begin field maintenance?"
                  : isReturned
                    ? "Submit updated correction evidence"
                    : "Finished repair? Upload completion evidence"}
              </p>
            </div>

            {c.status === "assigned" ? (
              <Button
                size="lg"
                disabled={starting}
                isLoading={starting}
                onClick={() => setConfirmStartOpen(true)}
                className="w-full sm:w-auto"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Start Work
              </Button>
            ) : (
              <Button size="lg" variant="navy" className="w-full sm:w-auto" asChild>
                <Link to={`/worker/tasks/${detail.id}/complete`}>
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  {isReturned ? "Resubmit Repair Evidence" : "Submit Repair Evidence"}
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Complaint Information */}
      <Card className="shadow-civic">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-primary">{c.complaint_code}</span>
            <Badge variant="warning">{c.priority}</Badge>
            <Badge variant="secondary" className="capitalize">
              {c.category.replace(/_/g, " ")} &middot; {c.issue_type.replace(/_/g, " ")}
            </Badge>
          </div>
          <CardTitle className="text-lg">{c.title}</CardTitle>
          <CardDescription className="text-xs">
            Reported: {c.created_at ? new Date(c.created_at).toLocaleString() : "—"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Citizen Description
            </h3>
            <p className="leading-relaxed text-charcoal">{c.description}</p>
          </div>

          {detail.instructions && (
            <div className="rounded-md border bg-background p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-navy">
                Administrator Instructions
              </p>
              <p className="mt-1 text-sm text-charcoal">{detail.instructions}</p>
            </div>
          )}

          {detail.complaint_images && detail.complaint_images.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Original Complaint Photos
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {detail.complaint_images.map((img) => (
                  <AuthorizedImage
                    key={img.id}
                    downloadUrl={img.download_url}
                    alt={img.original_filename || "Reported problem"}
                    className="h-44 w-full border"
                  />
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Location & Open in Maps */}
      <Card className="shadow-civic">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
              Site Location
            </CardTitle>
            <CardDescription className="text-xs">
              {c.address || c.ward_or_zone || "Pinned coordinates"} &middot;{" "}
              <span className="font-mono">
                {c.latitude.toFixed(6)}, {c.longitude.toFixed(6)}
              </span>
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Open in Maps
            </a>
          </Button>
        </CardHeader>
        <CardContent>
          <LocationPickerMap
            latitude={c.latitude}
            longitude={c.longitude}
            readOnly
            heightClass="h-60"
          />
        </CardContent>
      </Card>

      {/* Previously Submitted Evidence (preserved history) */}
      {detail.repair_evidence && detail.repair_evidence.length > 0 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="text-base">Submitted Repair Evidence History</CardTitle>
            <CardDescription>All previous submissions are preserved for auditability</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {detail.repair_evidence.map((ev) => (
              <div key={ev.id} className="space-y-2 rounded-lg border bg-background p-2.5 text-xs">
                <AuthorizedImage
                  downloadUrl={ev.download_url}
                  alt="Submitted repair evidence"
                  className="h-40 w-full"
                />
                <div className="flex items-center justify-between">
                  <Badge
                    variant={
                      ev.verification_status === "approved"
                        ? "success"
                        : ev.verification_status === "rejected"
                          ? "destructive"
                          : "warning"
                    }
                  >
                    {ev.verification_status}
                  </Badge>
                  <span className="text-muted-foreground">
                    {ev.created_at ? new Date(ev.created_at).toLocaleDateString() : ""}
                  </span>
                </div>
                {ev.notes && <p className="text-charcoal">{ev.notes}</p>}
                {ev.verification_notes && (
                  <p className="text-destructive">Admin note: {ev.verification_notes}</p>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <ConfirmationDialog
        open={confirmStartOpen}
        onClose={() => setConfirmStartOpen(false)}
        onConfirm={() => void handleStartWork()}
        title="Start Field Maintenance Work?"
        description={`Complaint: ${c.complaint_code} | Issue: ${c.issue_type.replace(/_/g, " ")} | Location: ${c.address || c.ward_or_zone || `${c.latitude.toFixed(4)}, ${c.longitude.toFixed(4)}`}. Status will change to In Progress and administrators will be notified.`}
        confirmLabel="Confirm Start Work"
      />
    </PageTransition>
  );
}
