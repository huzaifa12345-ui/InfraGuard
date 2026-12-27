import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Ban,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Undo2,
  UserCheck,
  Users,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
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
  ProgressBar,
  Skeleton,
  StatusBadge,
  Textarea,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  assignComplaintToWorkerApi,
  cancelWorkerAssignmentApi,
  fetchAdminComplaints,
  fetchRecommendedWorkers,
  fetchWorkersProgress,
  reassignComplaintToWorkerApi,
  reviewAdminComplaint,
  type AdminComplaintRow,
  type RecommendedWorkerItem,
  type WorkerProgressItem,
} from "@/services/adminService";
import { cn } from "@/utils/cn";

type AssignmentTab = "queue" | "active" | "progress";

export function AdminAssignmentsPage() {
  const { pushToast } = useToast();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState<AssignmentTab>("queue");
  const [allComplaints, setAllComplaints] = useState<AdminComplaintRow[]>([]);
  const [workerProgress, setWorkerProgress] = useState<WorkerProgressItem[]>([]);

  const [selectedComplaint, setSelectedComplaint] = useState<AdminComplaintRow | null>(null);
  const [recommended, setRecommended] = useState<RecommendedWorkerItem[]>([]);
  const [selectedWorker, setSelectedWorker] = useState<RecommendedWorkerItem | null>(null);
  const [instructions, setInstructions] = useState("");
  const [actionReason, setActionReason] = useState("");

  const [confirmMode, setConfirmMode] = useState<"assign" | "reassign" | "cancel" | "decline" | null>(
    null,
  );

  const [isLoading, setIsLoading] = useState(true);
  const [loadingWorkers, setLoadingWorkers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const approvedComplaints = useMemo(
    () => allComplaints.filter((c) => c.status === "approved"),
    [allComplaints],
  );

  const activeAssignedComplaints = useMemo(
    () =>
      allComplaints.filter(
        (c) =>
          (c.status === "assigned" ||
            c.status === "in_progress" ||
            c.status === "returned_for_correction") &&
          Boolean(c.active_assignment),
      ),
    [allComplaints],
  );

  const loadAll = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [complaintsList, progressList] = await Promise.all([
        fetchAdminComplaints({ limit: 150 }),
        fetchWorkersProgress(),
      ]);
      setAllComplaints(complaintsList);
      setWorkerProgress(progressList);

      const paramCode = searchParams.get("code")?.toUpperCase();
      if (paramCode) {
        const match = complaintsList.find((c) => c.complaint_code === paramCode);
        if (match) {
          setSelectedComplaint(match);
          if (match.status !== "approved" && match.active_assignment) {
            setTab("active");
          }
          return;
        }
      }
      const firstApproved = complaintsList.find((c) => c.status === "approved") ?? null;
      const firstActive =
        complaintsList.find(
          (c) =>
            (c.status === "assigned" ||
              c.status === "in_progress" ||
              c.status === "returned_for_correction") &&
            Boolean(c.active_assignment),
        ) ?? null;

      setSelectedComplaint((prev) => {
        if (prev) {
          const updated = complaintsList.find((c) => c.complaint_code === prev.complaint_code);
          if (updated && (updated.status === "approved" || updated.active_assignment)) {
            return updated;
          }
        }
        return tab === "active" ? firstActive : firstApproved;
      });
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (tab === "queue") {
      if (!selectedComplaint || selectedComplaint.status !== "approved") {
        setSelectedComplaint(approvedComplaints[0] ?? null);
        setSelectedWorker(null);
      }
    } else if (tab === "active") {
      if (
        !selectedComplaint ||
        !selectedComplaint.active_assignment ||
        selectedComplaint.status === "approved"
      ) {
        setSelectedComplaint(activeAssignedComplaints[0] ?? null);
        setSelectedWorker(null);
      }
    }
  }, [tab, approvedComplaints, activeAssignedComplaints]);

  useEffect(() => {
    if (!selectedComplaint || tab === "progress") {
      setRecommended([]);
      return;
    }
    setLoadingWorkers(true);
    fetchRecommendedWorkers(selectedComplaint.category)
      .then((list) => setRecommended(list))
      .catch((err) => setError(extractApiErrorMessage(err)))
      .finally(() => setLoadingWorkers(false));
  }, [selectedComplaint, tab]);

  const handleConfirmAction = async () => {
    if (!selectedComplaint) return;
    try {
      if (confirmMode === "assign" && selectedWorker) {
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
      } else if (confirmMode === "reassign" && selectedWorker && selectedComplaint.active_assignment) {
        await reassignComplaintToWorkerApi(selectedComplaint.active_assignment.id, {
          new_worker_id: selectedWorker.id,
          reason: actionReason.trim() || "Reassigned by administrator",
          instructions: instructions.trim() || undefined,
        });
        pushToast({
          title: "Complaint Reassigned",
          description: `${selectedComplaint.complaint_code} moved to ${selectedWorker.full_name}.`,
          tone: "success",
        });
      } else if (confirmMode === "cancel" && selectedComplaint.active_assignment) {
        if (actionReason.trim().length < 3) {
          pushToast({
            title: "Reason required",
            description: "Please provide a brief reason to unassign this worker.",
            tone: "error",
          });
          return;
        }
        await cancelWorkerAssignmentApi(selectedComplaint.active_assignment.id, actionReason.trim());
        pushToast({
          title: "Assignment Cancelled",
          description: `${selectedComplaint.complaint_code} returned to Approved queue.`,
          tone: "success",
        });
      } else if (confirmMode === "decline") {
        if (actionReason.trim().length < 5) {
          pushToast({
            title: "Decline reason required",
            description: "Enter at least 5 characters explaining why this application is declined.",
            tone: "error",
          });
          return;
        }
        await reviewAdminComplaint(selectedComplaint.complaint_code, {
          decision: "reject",
          remarks: actionReason.trim(),
        });
        pushToast({
          title: "Application Declined",
          description: `${selectedComplaint.complaint_code} was declined and the citizen has been notified.`,
          tone: "success",
        });
      }

      setInstructions("");
      setActionReason("");
      setSelectedWorker(null);
      setConfirmMode(null);
      await loadAll();
    } catch (err) {
      pushToast({ title: "Action Failed", description: extractApiErrorMessage(err), tone: "error" });
    }
  };

  const currentList = tab === "queue" ? approvedComplaints : activeAssignedComplaints;
  const isReassignMode = tab === "active" && Boolean(selectedComplaint?.active_assignment);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Worker Dispatch & Progress Management"
        description="Assign approved complaints, reassign or unassign active jobs, decline invalid applications, and track live worker progress."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Assignments" },
        ]}
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setTab("queue")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
            tab === "queue"
              ? "bg-navy text-white shadow-civic"
              : "bg-card text-charcoal hover:bg-muted",
          )}
        >
          <UserCheck className="h-4 w-4" aria-hidden="true" />
          Assign Queue
          <Badge variant={tab === "queue" ? "secondary" : "outline"}>{approvedComplaints.length}</Badge>
        </button>

        <button
          type="button"
          onClick={() => setTab("active")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
            tab === "active"
              ? "bg-navy text-white shadow-civic"
              : "bg-card text-charcoal hover:bg-muted",
          )}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Active Assignments (Reassign / Cancel)
          <Badge variant={tab === "active" ? "secondary" : "outline"}>
            {activeAssignedComplaints.length}
          </Badge>
        </button>

        <button
          type="button"
          onClick={() => setTab("progress")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
            tab === "progress"
              ? "bg-navy text-white shadow-civic"
              : "bg-card text-charcoal hover:bg-muted",
          )}
        >
          <Activity className="h-4 w-4" aria-hidden="true" />
          Worker Progress Tracker
          <Badge variant={tab === "progress" ? "secondary" : "outline"}>{workerProgress.length}</Badge>
        </button>
      </div>

      {error && <ErrorState title="Dispatch error" message={error} onRetry={() => void loadAll()} />}

      {isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : tab === "progress" ? (
        /* TAB 3: LIVE WORKER PROGRESS TRACKER */
        workerProgress.length === 0 ? (
          <EmptyState
            title="No maintenance workers found"
            description="Create field worker accounts in Worker Management to monitor live repair progress."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {workerProgress.map((w) => {
              const capacityPct =
                w.max_active_assignments > 0
                  ? Math.min(100, Math.round((w.current_active_assignments / w.max_active_assignments) * 100))
                  : 0;
              return (
                <Card key={w.worker_id} className="shadow-civic">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                          <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                          {w.full_name}
                        </CardTitle>
                        <CardDescription>
                          {w.email} &middot;{" "}
                          <span className="capitalize">
                            {(w.specialization || "general").replace(/_/g, " ")}
                          </span>
                          {w.service_zone ? ` · ${w.service_zone}` : ""}
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant={w.is_active ? "success" : "destructive"}>
                          {w.is_active ? "Active" : "Inactive"}
                        </Badge>
                        <Badge
                          variant={
                            w.availability_status === "available"
                              ? "success"
                              : w.availability_status === "busy"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {w.availability_status.replace(/_/g, " ")}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Workload & Completion Progress Bars */}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-muted-foreground">Active Capacity</span>
                          <span className="font-semibold text-navy">
                            {w.current_active_assignments} / {w.max_active_assignments}
                          </span>
                        </div>
                        <ProgressBar value={capacityPct} />
                      </div>
                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-muted-foreground">Completion Rate</span>
                          <span className="font-semibold text-primary">
                            {w.metrics.completion_rate}% ({w.metrics.completed}/{w.metrics.total_handled})
                          </span>
                        </div>
                        <ProgressBar value={w.metrics.completion_rate} />
                      </div>
                    </div>

                    {/* Status Breakdown Pills */}
                    <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                      <div className="rounded-md bg-muted/60 p-1.5">
                        <div className="font-bold text-navy">{w.metrics.assigned}</div>
                        <div className="text-muted-foreground">Assigned</div>
                      </div>
                      <div className="rounded-md bg-muted/60 p-1.5">
                        <div className="font-bold text-primary">{w.metrics.in_progress}</div>
                        <div className="text-muted-foreground">Working</div>
                      </div>
                      <div className="rounded-md bg-muted/60 p-1.5">
                        <div className="font-bold text-amber-700">{w.metrics.work_submitted}</div>
                        <div className="text-muted-foreground">Submitted</div>
                      </div>
                      <div className="rounded-md bg-muted/60 p-1.5">
                        <div className="font-bold text-destructive">
                          {w.metrics.returned_for_correction}
                        </div>
                        <div className="text-muted-foreground">Returned</div>
                      </div>
                      <div className="rounded-md bg-teal-soft/70 p-1.5">
                        <div className="font-bold text-primary">{w.metrics.completed}</div>
                        <div className="text-muted-foreground">Resolved</div>
                      </div>
                    </div>

                    {/* Active Tasks List */}
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Active Field Tasks ({w.active_tasks.length})
                      </p>
                      {w.active_tasks.length === 0 ? (
                        <p className="rounded-md border border-dashed p-2.5 text-xs text-muted-foreground">
                          No active field tasks right now — ready for new dispatch.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {w.active_tasks.map((task) => (
                            <div
                              key={task.assignment_id}
                              className="flex items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-semibold text-primary">
                                    {task.complaint_code}
                                  </span>
                                  <StatusBadge status={task.status} />
                                </div>
                                <p className="truncate font-medium text-navy">{task.title}</p>
                              </div>
                              <Button size="sm" variant="ghost" asChild>
                                <Link to={`/admin/complaints/${task.complaint_code}`}>
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </Link>
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : currentList.length === 0 ? (
        <EmptyState
          title={
            tab === "queue"
              ? "No approved complaints waiting for assignment"
              : "No active worker assignments right now"
          }
          description={
            tab === "queue"
              ? "Approve pending complaints in the Application Box so they appear here for dispatch."
              : "Assign an approved complaint from the Assign Queue tab to manage active field work."
          }
        />
      ) : (
        /* TAB 1 & TAB 2: ASSIGN / REASSIGN / CANCEL / DECLINE WORKSPACE */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Complaints List */}
          <div className="space-y-2.5 lg:col-span-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {tab === "queue"
                ? `Approved Queue (${approvedComplaints.length})`
                : `Active Assignments (${activeAssignedComplaints.length})`}
            </h2>
            {currentList.map((c) => {
              const isSelected = selectedComplaint?.complaint_code === c.complaint_code;
              return (
                <button
                  key={c.complaint_code}
                  type="button"
                  onClick={() => {
                    setSelectedComplaint(c);
                    setSelectedWorker(null);
                    setActionReason("");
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
                  {c.active_assignment && (
                    <p className="mt-1 text-xs font-medium text-primary">
                      Assigned to: {c.active_assignment.worker_name ?? `Worker #${c.active_assignment.worker_id}`}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right: Dispatch / Reassign / Decline Controls */}
          <div className="space-y-4 lg:col-span-7">
            {selectedComplaint && (
              <Card className="shadow-civic">
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle>
                        {isReassignMode
                          ? `Manage Assignment — ${selectedComplaint.complaint_code}`
                          : `Assign or Decline — ${selectedComplaint.complaint_code}`}
                      </CardTitle>
                      <CardDescription>
                        {isReassignMode
                          ? `Currently assigned to ${selectedComplaint.active_assignment?.worker_name ?? "worker"}. Select another worker to reassign, or unassign / decline below.`
                          : `Ranked by specialization (${selectedComplaint.category.replace(/_/g, " ")}), availability, and workload.`}
                      </CardDescription>
                    </div>
                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/admin/complaints/${selectedComplaint.complaint_code}`}>
                        View Full Detail
                      </Link>
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FieldWrapper
                    id="asg-instructions"
                    label={isReassignMode ? "New Worker Instructions (Optional)" : "Field Instructions (Optional)"}
                  >
                    <Textarea
                      id="asg-instructions"
                      rows={2}
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Safety gear, access notes, or specific repair instructions..."
                    />
                  </FieldWrapper>

                  {/* Recommended Workers */}
                  {loadingWorkers ? (
                    <Skeleton className="h-40 w-full" />
                  ) : recommended.length === 0 ? (
                    <EmptyState
                      title="No workers available"
                      description="Create or activate workers in Worker Management first."
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {recommended.map((w) => {
                        const isCurrentWorker =
                          selectedComplaint.active_assignment?.worker_id === w.id;
                        const isPicked = selectedWorker?.id === w.id;
                        return (
                          <div
                            key={w.id}
                            className={cn(
                              "flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between",
                              isPicked
                                ? "border-primary bg-teal-soft/50"
                                : isCurrentWorker
                                  ? "border-primary/40 bg-muted/40"
                                  : "border-border bg-background",
                            )}
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-navy">{w.full_name}</span>
                                <Badge variant="navy">Score: {w.suitability_score}</Badge>
                                {isCurrentWorker && <Badge variant="secondary">Current Worker</Badge>}
                                <Badge variant={w.eligible ? "success" : "destructive"}>
                                  {w.availability?.availability_status ?? "offline"}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                Specialization:{" "}
                                <span className="capitalize">
                                  {(w.availability?.specialization ?? "general").replace(/_/g, " ")}
                                </span>{" "}
                                &middot; Active: {w.availability?.current_active_assignments ?? 0}/
                                {w.availability?.max_active_assignments ?? 5} &middot; Completed:{" "}
                                {w.completed_assignments}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant={isPicked ? "default" : "outline"}
                              disabled={!w.eligible || isCurrentWorker}
                              onClick={() => {
                                setSelectedWorker(w);
                                setConfirmMode(isReassignMode ? "reassign" : "assign");
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {isCurrentWorker
                                ? "Assigned"
                                : isReassignMode
                                  ? "Reassign Here"
                                  : "Assign"}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Admin Unassign & Decline Controls */}
                  <div className="space-y-3 border-t border-border pt-4">
                    <FieldWrapper
                      id="asg-reason"
                      label="Reason for Reassignment, Unassignment, or Declining"
                      helperText="Required if you unassign a worker or decline/reject this complaint."
                    >
                      <Textarea
                        id="asg-reason"
                        rows={2}
                        value={actionReason}
                        onChange={(e) => setActionReason(e.target.value)}
                        placeholder="e.g., Worker unavailable in sector, duplicate site report, or outside municipal jurisdiction..."
                      />
                    </FieldWrapper>

                    <div className="flex flex-wrap gap-2">
                      {isReassignMode && (
                        <Button
                          variant="outline"
                          onClick={() => setConfirmMode("cancel")}
                        >
                          <Undo2 className="h-4 w-4" aria-hidden="true" />
                          Unassign Back to Approved
                        </Button>
                      )}
                      {(selectedComplaint.status === "approved" ||
                        selectedComplaint.status === "assigned") && (
                        <Button
                          variant="destructive"
                          onClick={() => setConfirmMode("decline")}
                        >
                          <Ban className="h-4 w-4" aria-hidden="true" />
                          Decline Application
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Unified Confirmation Dialog */}
      <ConfirmationDialog
        open={confirmMode !== null}
        onClose={() => setConfirmMode(null)}
        title={
          confirmMode === "assign"
            ? "Confirm Worker Assignment"
            : confirmMode === "reassign"
              ? "Confirm Worker Reassignment"
              : confirmMode === "cancel"
                ? "Unassign Maintenance Worker?"
                : "Decline / Reject Application?"
        }
        description={
          confirmMode === "assign"
            ? `Assign ${selectedComplaint?.complaint_code} to ${selectedWorker?.full_name}? The complaint will move to Assigned and notify both worker and citizen.`
            : confirmMode === "reassign"
              ? `Reassign ${selectedComplaint?.complaint_code} to ${selectedWorker?.full_name}? The previous worker's workload will be freed automatically.`
              : confirmMode === "cancel"
                ? `Cancel the active worker assignment for ${selectedComplaint?.complaint_code} and return it to Approved status?`
                : `Decline and reject ${selectedComplaint?.complaint_code}? The citizen will be notified with your reason.`
        }
        confirmLabel={
          confirmMode === "assign"
            ? "Confirm Assignment"
            : confirmMode === "reassign"
              ? "Confirm Reassignment"
              : confirmMode === "cancel"
                ? "Unassign Worker"
                : "Decline Application"
        }
        destructive={confirmMode === "decline" || confirmMode === "cancel"}
        onConfirm={handleConfirmAction}
      />
    </PageTransition>
  );
}
