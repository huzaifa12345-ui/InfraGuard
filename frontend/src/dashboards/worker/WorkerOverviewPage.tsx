import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, CheckSquare, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchWorkerAssignments, type WorkerAssignmentRow } from "@/services/workerService";

export function WorkerOverviewPage() {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState<WorkerAssignmentRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setAssignments(await fetchWorkerAssignments());
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const totalAssigned = assignments.length;
  const pendingCount = assignments.filter(
    (a) => a.is_active && a.complaint?.status === "assigned",
  ).length;
  const inProgressCount = assignments.filter(
    (a) => a.is_active && a.complaint?.status === "in_progress",
  ).length;
  const submittedCount = assignments.filter(
    (a) => a.is_active && a.complaint?.status === "work_submitted",
  ).length;
  const returnedTasks = assignments.filter(
    (a) => a.is_active && a.complaint?.status === "returned_for_correction",
  );
  const completedCount = assignments.filter(
    (a) => a.assignment_status === "completed" || a.complaint?.status === "resolved",
  ).length;

  const newlyAssigned = assignments.filter(
    (a) => a.is_active && a.complaint?.status === "assigned",
  );

  const stats = [
    { label: "Total Assigned", value: totalAssigned },
    { label: "Pending Start", value: pendingCount },
    { label: "In Progress", value: inProgressCount },
    { label: "Submitted", value: submittedCount },
    { label: "Returned", value: returnedTasks.length },
    { label: "Completed", value: completedCount },
  ];

  return (
    <PageTransition className="space-y-6">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Field Maintenance Portal
        </p>
        <h1 className="text-2xl font-bold text-navy">
          Welcome, {user?.full_name ?? "Maintenance Worker"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Review newly assigned jobs, navigate to repair sites, and submit completion photographs.
        </p>
      </div>

      {error && <ErrorState title="Could not load tasks" message={error} onRetry={() => void load()} />}

      {/* Highlighted Returned for Correction Banner */}
      {returnedTasks.length > 0 && (
        <div
          role="alert"
          className="space-y-3 rounded-lg border border-danger/40 bg-danger-soft p-4 shadow-civic"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-navy">
                Action Required: {returnedTasks.length} Task(s) Returned for Correction
              </h2>
              <p className="text-xs text-charcoal">
                An administrator requested additional repair work or clearer completion evidence.
              </p>
            </div>
          </div>
          <div className="space-y-2">
            {returnedTasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col gap-2 rounded-md border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <span className="font-mono text-xs font-semibold text-destructive">
                    {task.complaint?.complaint_code}
                  </span>
                  <p className="text-sm font-semibold text-navy">{task.complaint?.title}</p>
                </div>
                <Button size="sm" variant="destructive" asChild>
                  <Link to={`/worker/tasks/${task.id}`}>Inspect &amp; Resubmit</Link>
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6 Required Task Statistics */}
      <section aria-label="Task statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="p-4">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="mt-2 h-7 w-12" />
              </Card>
            ))
          : stats.map((st) => (
              <Card key={st.label} className="shadow-civic">
                <CardHeader className="pb-1 pt-4">
                  <CardDescription className="text-xs font-medium">{st.label}</CardDescription>
                </CardHeader>
                <CardContent className="pb-4">
                  <div className="font-heading text-2xl font-bold text-navy">{st.value}</div>
                </CardContent>
              </Card>
            ))}
      </section>

      {/* Newly Assigned Work Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-navy">Newly Assigned Work</h2>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/worker/tasks">
              All Tasks <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : newlyAssigned.length === 0 ? (
          <EmptyState
            icon={<CheckSquare className="h-5 w-5" />}
            title="No newly assigned tasks waiting"
            description="When an administrator assigns a road or drainage repair to you, it will appear here."
          />
        ) : (
          <div className="space-y-3">
            {newlyAssigned.map((task) => (
              <Card key={task.id} className="border-primary/25 shadow-civic">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-primary">
                      {task.complaint?.complaint_code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="warning">{task.complaint?.priority}</Badge>
                      {task.complaint && <StatusBadge status={task.complaint.status} />}
                    </div>
                  </div>
                  <CardTitle className="text-base">{task.complaint?.title}</CardTitle>
                  <CardDescription className="flex items-center gap-1.5 text-xs">
                    <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    {task.complaint?.address ||
                      task.complaint?.ward_or_zone ||
                      "Location pinned on map"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button size="lg" className="w-full" asChild>
                    <Link to={`/worker/tasks/${task.id}`}>
                      Open Task Details
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </PageTransition>
  );
}
