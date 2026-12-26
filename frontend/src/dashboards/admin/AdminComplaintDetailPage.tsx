import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, ShieldAlert, UserCheck, XCircle } from "lucide-react";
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
  FieldWrapper,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
  Textarea,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  fetchAdminComplaintDetail,
  reviewAdminComplaint,
  type AdminComplaintDetail,
} from "@/services/adminService";

export function AdminComplaintDetailPage() {
  const { complaintCode = "" } = useParams();
  const { pushToast } = useToast();

  const [detail, setDetail] = useState<AdminComplaintDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [priority, setPriority] = useState("medium");
  const [remarks, setRemarks] = useState("");
  const [pendingAction, setPendingAction] = useState<"approve" | "reject" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = async () => {
    if (!complaintCode) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAdminComplaintDetail(complaintCode);
      setDetail(data);
      setPriority(data.priority);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [complaintCode]);

  const executeReview = async () => {
    if (!detail || !pendingAction) return;
    if (pendingAction === "reject" && remarks.trim().length < 3) {
      setActionError("A clear rejection reason (at least 3 characters) is required.");
      return;
    }
    setActionError(null);
    try {
      await reviewAdminComplaint(detail.complaint_code, {
        decision: pendingAction,
        remarks: remarks.trim() || undefined,
        priority,
      });
      pushToast({
        title: `Complaint ${pendingAction === "approve" ? "Approved" : "Rejected"}`,
        description: `${detail.complaint_code} status updated in database.`,
        tone: pendingAction === "approve" ? "success" : "warning",
      });
      setRemarks("");
      await load();
    } catch (err) {
      setActionError(extractApiErrorMessage(err));
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/admin/complaints">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Application Box
          </Link>
        </Button>
        <ErrorState title="Could not load complaint" message={error ?? "Not found."} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title={detail.complaint_code}
        description={detail.title}
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Application Box", to: "/admin/complaints" },
          { label: detail.complaint_code },
        ]}
        actions={
          <>
            <StatusBadge status={detail.status} />
            {detail.status === "approved" && (
              <Button size="sm" asChild>
                <Link to={`/admin/assignments?code=${detail.complaint_code}`}>
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                  Assign Worker
                </Link>
              </Button>
            )}
            {detail.status === "work_submitted" && (
              <Button size="sm" asChild>
                <Link to="/admin/verification">Open Verification</Link>
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle>Citizen Submission</CardTitle>
              <CardDescription>
                Submitted by {detail.citizen?.full_name ?? `User #${detail.citizen_id}`} (
                {detail.citizen?.email ?? "—"}) &middot;{" "}
                {detail.created_at ? new Date(detail.created_at).toLocaleString() : "—"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid gap-3 rounded-md bg-background p-3.5 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">Category</p>
                  <p className="font-semibold capitalize text-navy">
                    {detail.category.replace(/_/g, " ")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Issue Type</p>
                  <p className="font-semibold capitalize text-navy">
                    {detail.issue_type.replace(/_/g, " ")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Priority</p>
                  <p className="font-semibold capitalize text-navy">{detail.priority}</p>
                </div>
              </div>

              <div>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Description
                </h3>
                <p className="leading-relaxed text-charcoal">{detail.description}</p>
              </div>

              {detail.ml_classification && (
                <div className="space-y-2 rounded-md border bg-teal-soft/40 p-3.5 text-xs text-charcoal">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-navy">
                      ML Classification Suggestion ({detail.ml_classification.model_version})
                    </span>
                    <Badge
                      variant={detail.ml_classification.is_uncertain ? "warning" : "success"}
                    >
                      {detail.ml_classification.available && detail.ml_classification.predicted_category
                        ? `${detail.ml_classification.predicted_category.replace(/_/g, " ")} (${(detail.ml_classification.confidence * 100).toFixed(1)}%)`
                        : "Model Unavailable"}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{detail.ml_classification.note}</p>
                </div>
              )}

              {detail.priority_suggestion && (
                <div className="space-y-2 rounded-md border bg-background p-3.5 text-xs text-charcoal">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-navy">
                      Rule-Based Priority Suggestion
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge variant="warning" className="capitalize">
                        Suggested: {detail.priority_suggestion.suggested_priority}
                      </Badge>
                      {detail.status === "pending" && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setPriority(detail.priority_suggestion!.suggested_priority)}
                        >
                          Apply
                        </Button>
                      )}
                    </div>
                  </div>
                  <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                    {detail.priority_suggestion.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  <p className="text-[11px] italic text-muted-foreground">
                    {detail.priority_suggestion.disclaimer}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle>Original Photographs</CardTitle>
            </CardHeader>
            <CardContent>
              {detail.images.length === 0 ? (
                <p className="text-sm text-muted-foreground">No photographs submitted.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {detail.images.map((img) => (
                    <AuthorizedImage
                      key={img.id}
                      downloadUrl={img.download_url}
                      alt={img.original_filename || "Citizen submission"}
                      className="h-44 w-full border"
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {detail.related_complaints && detail.related_complaints.length > 0 && (
            <Card className="shadow-civic">
              <CardHeader>
                <CardTitle className="text-base">
                  Related Complaints (Possible Relationships — Human Review)
                </CardTitle>
                <CardDescription>
                  Nearby or similar reports surfaced for inspection; never auto-merged.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {detail.related_complaints.map((rel) => (
                  <Link
                    key={rel.complaint_code}
                    to={`/admin/complaints/${rel.complaint_code}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background p-3 transition-colors hover:border-primary/40"
                  >
                    <div>
                      <span className="font-mono font-semibold text-primary">
                        {rel.complaint_code}
                      </span>{" "}
                      <span className="font-medium text-navy">{rel.title}</span>
                      <p className="mt-0.5 text-muted-foreground">
                        {rel.location} &middot; {rel.distance_meters} m away &middot;{" "}
                        {rel.similarity_percent}% similarity
                      </p>
                    </div>
                    <StatusBadge status={rel.status} />
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}

          {detail.duplicate_attempts && detail.duplicate_attempts.length > 0 && (
            <Card className="shadow-civic">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldAlert className="h-4 w-4 text-amber-dark" aria-hidden="true" />
                  Duplicate Detection Results
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {detail.duplicate_attempts.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border bg-background p-2.5"
                  >
                    <span>
                      Combined Score: <strong>{(d.combined_score * 100).toFixed(0)}%</strong> &middot;
                      Distance:{" "}
                      <strong>
                        {d.geo_distance_meters !== null ? `${d.geo_distance_meters.toFixed(1)} m` : "—"}
                      </strong>
                    </span>
                    <Badge variant={d.flagged_as_duplicate ? "warning" : "secondary"}>
                      {d.flagged_as_duplicate ? "Flagged Duplicate" : "Evaluated"}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right Column: Review Actions + Map + Status History */}
        <div className="space-y-6 lg:col-span-5">
          {detail.status === "pending" && (
            <Card className="border-primary/30 shadow-civic">
              <CardHeader>
                <CardTitle>Administrative Review</CardTitle>
                <CardDescription>
                  Approve for worker dispatch or reject with a mandatory reason.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {actionError && <ErrorState title="Review action error" message={actionError} />}

                <FieldWrapper id="rev-priority" label="Priority Level">
                  <Select
                    id="rev-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    options={[
                      { value: "low", label: "Low" },
                      { value: "medium", label: "Medium" },
                      { value: "high", label: "High" },
                      { value: "critical", label: "Critical" },
                    ]}
                  />
                </FieldWrapper>

                <FieldWrapper
                  id="rev-remarks"
                  label="Administrative Remarks"
                  helperText="Optional for approval; required when rejecting a complaint."
                >
                  <Textarea
                    id="rev-remarks"
                    rows={3}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Add triage notes or rejection reason..."
                  />
                </FieldWrapper>

                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setPendingAction("approve");
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Approve
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      if (remarks.trim().length < 3) {
                        setActionError("Please enter a rejection reason before rejecting.");
                        return;
                      }
                      setActionError(null);
                      setPendingAction("reject");
                    }}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Reject
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle>Location Map</CardTitle>
              <CardDescription>
                {detail.address || detail.ward_or_zone || "Pinned coordinates"} &middot;{" "}
                <span className="font-mono text-xs">
                  {detail.latitude.toFixed(5)}, {detail.longitude.toFixed(5)}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LocationPickerMap
                latitude={detail.latitude}
                longitude={detail.longitude}
                readOnly
                heightClass="h-56"
              />
            </CardContent>
          </Card>

          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                Status History
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3 border-l-2 border-primary/30 pl-4">
                {detail.status_history.map((h) => (
                  <li key={h.id} className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={h.new_status} />
                      <span className="text-xs text-muted-foreground">
                        {h.created_at ? new Date(h.created_at).toLocaleString() : ""}
                      </span>
                    </div>
                    {h.remarks && <p className="text-xs text-charcoal">{h.remarks}</p>}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmationDialog
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        onConfirm={() => void executeReview()}
        destructive={pendingAction === "reject"}
        title={
          pendingAction === "approve"
            ? `Approve ${detail.complaint_code}?`
            : `Reject ${detail.complaint_code}?`
        }
        description={
          pendingAction === "approve"
            ? "This moves the complaint to Approved so it can be assigned to a maintenance worker."
            : "This marks the complaint as Rejected and notifies the citizen with your reason."
        }
        confirmLabel={pendingAction === "approve" ? "Confirm Approval" : "Confirm Rejection"}
      />
    </PageTransition>
  );
}
