import { useEffect, useState } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { AuthorizedImage } from "@/components/common/AuthorizedImage";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  FieldWrapper,
  PageHeader,
  Skeleton,
  StatusBadge,
  Textarea,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  fetchAdminComplaintDetail,
  fetchAdminComplaints,
  verifyAdminWork,
  type AdminComplaintDetail,
  type AdminComplaintRow,
} from "@/services/adminService";
import { cn } from "@/utils/cn";

export function AdminVerificationPage() {
  const { pushToast } = useToast();
  const [queue, setQueue] = useState<AdminComplaintRow[]>([]);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminComplaintDetail | null>(null);
  const [remarks, setRemarks] = useState("");
  const [decision, setDecision] = useState<"approve" | "return" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await fetchAdminComplaints({ status: "work_submitted", limit: 100 });
      setQueue(list);
      setSelectedCode(list[0]?.complaint_code ?? null);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadQueue();
  }, []);

  useEffect(() => {
    if (!selectedCode) {
      setDetail(null);
      return;
    }
    fetchAdminComplaintDetail(selectedCode)
      .then((d) => setDetail(d))
      .catch((err) => setError(extractApiErrorMessage(err)));
  }, [selectedCode]);

  const executeVerify = async () => {
    if (!detail || !decision) return;
    if (decision === "return" && remarks.trim().length < 3) {
      setActionError("Correction remarks (at least 3 characters) are required.");
      return;
    }
    setActionError(null);
    try {
      await verifyAdminWork(detail.complaint_code, {
        decision,
        remarks: remarks.trim() || undefined,
      });
      pushToast({
        title: decision === "approve" ? "Work Verified & Resolved" : "Returned for Correction",
        description: `${detail.complaint_code} updated and notifications sent.`,
        tone: decision === "approve" ? "success" : "warning",
      });
      setRemarks("");
      await loadQueue();
    } catch (err) {
      setActionError(extractApiErrorMessage(err));
    }
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Repair Verification"
        description="Compare original citizen photographs against worker completion evidence before marking complaints Resolved."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Verification" },
        ]}
      />

      {error && <ErrorState title="Could not load verification queue" message={error} onRetry={() => void loadQueue()} />}

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : queue.length === 0 ? (
        <EmptyState
          title="No submitted repairs awaiting verification"
          description="Complaints move here once an assigned field worker submits repair completion evidence."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Work Submitted ({queue.length})
            </h2>
            {queue.map((item) => (
              <button
                key={item.complaint_code}
                type="button"
                onClick={() => setSelectedCode(item.complaint_code)}
                className={cn(
                  "w-full rounded-lg border p-3.5 text-left transition-colors",
                  selectedCode === item.complaint_code
                    ? "border-primary bg-teal-soft/50"
                    : "border-border bg-card hover:border-primary/40",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-primary">
                    {item.complaint_code}
                  </span>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-1 text-sm font-medium text-navy">{item.title}</p>
                <p className="text-xs text-muted-foreground">
                  Worker: {item.active_assignment?.worker_name ?? "Assigned"}
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8">
            {detail && (
              <Card className="shadow-civic">
                <CardHeader>
                  <CardTitle>{detail.complaint_code} — Side-by-Side Verification</CardTitle>
                  <CardDescription>
                    Worker: {detail.active_assignment?.worker_name ?? "—"} &middot; Location:{" "}
                    {detail.address || detail.ward_or_zone || `${detail.latitude.toFixed(4)}, ${detail.longitude.toFixed(4)}`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Original Issue Photographs
                      </h3>
                      {detail.images.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No original photos.</p>
                      ) : (
                        detail.images.map((img) => (
                          <AuthorizedImage
                            key={img.id}
                            downloadUrl={img.download_url}
                            alt="Original complaint"
                            className="h-44 w-full border"
                          />
                        ))
                      )}
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Worker Repair Evidence
                      </h3>
                      {detail.repair_evidence.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No evidence photos found.</p>
                      ) : (
                        detail.repair_evidence.map((ev) => (
                          <div key={ev.id} className="space-y-1.5 rounded-md border bg-background p-2">
                            <AuthorizedImage
                              downloadUrl={ev.download_url}
                              alt="Repair completion evidence"
                              className="h-44 w-full"
                            />
                            {ev.notes && <p className="text-xs text-charcoal">{ev.notes}</p>}
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {actionError && <ErrorState title="Verification error" message={actionError} />}

                  <FieldWrapper
                    id="verify-remarks"
                    label="Verification / Correction Remarks"
                    helperText="Required if returning work for correction."
                  >
                    <Textarea
                      id="verify-remarks"
                      rows={3}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Confirm repair quality or describe what needs to be corrected..."
                    />
                  </FieldWrapper>

                  <div className="flex flex-wrap gap-3">
                    <Button
                      onClick={() => {
                        setActionError(null);
                        setDecision("approve");
                      }}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Approve Work &amp; Resolve
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => {
                        if (remarks.trim().length < 3) {
                          setActionError("Please enter correction remarks before returning work.");
                          return;
                        }
                        setActionError(null);
                        setDecision("return");
                      }}
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Return for Correction
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={decision !== null}
        onClose={() => setDecision(null)}
        onConfirm={() => void executeVerify()}
        destructive={decision === "return"}
        title={
          decision === "approve"
            ? `Mark ${detail?.complaint_code} as Resolved?`
            : `Return ${detail?.complaint_code} for Correction?`
        }
        description={
          decision === "approve"
            ? "This verifies the repair evidence, marks the complaint Resolved, frees worker capacity, and notifies the citizen and worker."
            : "This moves the complaint to Returned for Correction and notifies the worker while preserving all prior evidence."
        }
        confirmLabel={decision === "approve" ? "Confirm Resolution" : "Confirm Return"}
      />
    </PageTransition>
  );
}
