import { useEffect, useState } from "react";
import { UserCheck } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Badge,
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
  assignComplaintToWorkerApi,
  fetchAdminComplaints,
  fetchRecommendedWorkers,
  type AdminComplaintRow,
  type RecommendedWorkerItem,
} from "@/services/adminService";
import { cn } from "@/utils/cn";

export function AdminAssignmentsPage() {
  const { pushToast } = useToast();
  const [searchParams] = useSearchParams();

  const [approvedComplaints, setApprovedComplaints] = useState<AdminComplaintRow[]>([]);
  const [selectedComplaint, setSelectedComplaint] = useState<AdminComplaintRow | null>(null);
  const [recommended, setRecommended] = useState<RecommendedWorkerItem[]>([]);
  const [selectedWorker, setSelectedWorker] = useState<RecommendedWorkerItem | null>(null);
  const [instructions, setInstructions] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [loadingWorkers, setLoadingWorkers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadApproved = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await fetchAdminComplaints({ status: "approved", limit: 100 });
      setApprovedComplaints(list);
      const paramCode = searchParams.get("code")?.toUpperCase();
      const match = paramCode ? list.find((c) => c.complaint_code === paramCode) : list[0];
      setSelectedComplaint(match ?? null);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadApproved();
  }, []);

  useEffect(() => {
    if (!selectedComplaint) {
      setRecommended([]);
      return;
    }
    setLoadingWorkers(true);
    fetchRecommendedWorkers(selectedComplaint.category)
      .then((list) => setRecommended(list))
      .catch((err) => setError(extractApiErrorMessage(err)))
      .finally(() => setLoadingWorkers(false));
  }, [selectedComplaint]);

  const handleConfirmAssign = async () => {
    if (!selectedComplaint || !selectedWorker) return;
    try {
      await assignComplaintToWorkerApi({
        complaint_code: selectedComplaint.complaint_code,
        worker_id: selectedWorker.id,
        instructions: instructions.trim() || undefined,
      });
      pushToast({
        title: "Worker Assigned",
        description: `${selectedComplaint.complaint_code} assigned to ${selectedWorker.full_name}.`,
        tone: "success",
      });
      setInstructions("");
      setSelectedWorker(null);
      await loadApproved();
    } catch (err) {
      pushToast({ title: "Assignment Failed", description: extractApiErrorMessage(err), tone: "error" });
    }
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Intelligent Worker Assignment"
        description="Select an approved complaint to view workers ranked by specialization, availability, and workload."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Assignments" },
        ]}
      />

      {error && <ErrorState title="Assignment error" message={error} onRetry={() => void loadApproved()} />}

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : approvedComplaints.length === 0 ? (
        <EmptyState
          title="No approved complaints waiting for assignment"
          description="Approve pending complaints in the Application Box first so they appear here for dispatch."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Approved Complaints List */}
          <div className="space-y-2.5 lg:col-span-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Approved Queue ({approvedComplaints.length})
            </h2>
            {approvedComplaints.map((c) => {
              const isSelected = selectedComplaint?.complaint_code === c.complaint_code;
              return (
                <button
                  key={c.complaint_code}
                  type="button"
                  onClick={() => {
                    setSelectedComplaint(c);
                    setSelectedWorker(null);
                  }}
                  className={cn(
                    "w-full rounded-lg border p-4 text-left transition-all",
                    isSelected
                      ? "border-primary bg-teal-soft/50 shadow-civic"
                      : "border-border bg-card hover:border-primary/40",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">
                      {c.complaint_code}
                    </span>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-1 font-medium text-navy">{c.title}</p>
                  <p className="mt-0.5 text-xs capitalize text-muted-foreground">
                    {c.category.replace(/_/g, " ")} &middot; Priority: {c.priority}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right: Recommended Workers */}
          <div className="space-y-4 lg:col-span-7">
            {selectedComplaint && (
              <Card className="shadow-civic">
                <CardHeader>
                  <CardTitle>
                    Recommended Workers for {selectedComplaint.complaint_code}
                  </CardTitle>
                  <CardDescription>
                    Ranked by specialization ({selectedComplaint.category.replace(/_/g, " ")}),
                    availability, and current workload.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FieldWrapper id="asg-instructions" label="Field Instructions (Optional)">
                    <Textarea
                      id="asg-instructions"
                      rows={2}
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="e.g., Bring cold-mix asphalt and warning cones..."
                    />
                  </FieldWrapper>

                  {loadingWorkers ? (
                    <Skeleton className="h-32 w-full" />
                  ) : recommended.length === 0 ? (
                    <EmptyState
                      title="No active workers found"
                      description="Add maintenance workers in Worker Management first."
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {recommended.map((w) => (
                        <div
                          key={w.id}
                          className="flex flex-col gap-3 rounded-lg border bg-background/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-navy">{w.full_name}</span>
                              <Badge variant={w.eligible ? "success" : "secondary"}>
                                Score {w.suitability_score}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Spec:{" "}
                              <strong className="capitalize">
                                {(w.availability?.specialization ?? "general").replace(/_/g, " ")}
                              </strong>{" "}
                              &middot; Active: {w.availability?.current_active_assignments ?? 0}/
                              {w.availability?.max_active_assignments ?? 5} &middot; Completed:{" "}
                              {w.completed_assignments}
                            </p>
                            <p className="text-xs text-primary">
                              {w.recommendation_reasons.join(" · ")}
                            </p>
                          </div>

                          <Button
                            size="sm"
                            disabled={!w.eligible}
                            onClick={() => {
                              setSelectedWorker(w);
                              setConfirmOpen(true);
                            }}
                          >
                            <UserCheck className="h-4 w-4" aria-hidden="true" />
                            Assign
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={confirmOpen && Boolean(selectedWorker && selectedComplaint)}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void handleConfirmAssign()}
        title={`Assign ${selectedComplaint?.complaint_code} to ${selectedWorker?.full_name}?`}
        description="The backend will validate worker availability, update the complaint status to Assigned, and notify both the worker and citizen."
        confirmLabel="Confirm Assignment"
      />
    </PageTransition>
  );
}
