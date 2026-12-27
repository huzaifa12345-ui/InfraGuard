import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckSquare,
  ExternalLink,
  MapPin,
  Radio,
  Wrench,
} from "lucide-react";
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
  ProgressBar,
  Skeleton,
  StatusBadge,
  useToast,
} from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  fetchWorkerAssignments,
  fetchWorkerAvailability,
  updateWorkerAvailabilityApi,
  type WorkerAssignmentRow,
  type WorkerAvailabilityData,
} from "@/services/workerService";
import { cn } from "@/utils/cn";

const AVAILABILITY_OPTIONS: Array<{
  value: "available" | "busy" | "on_leave" | "offline";
  label: string;
}> = [
  { value: "available", label: "Available" },
  { value: "busy", label: "Busy" },
  { value: "on_leave", label: "On Leave" },
  { value: "offline", label: "Off Duty" },
];

export function WorkerOverviewPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [assignments, setAssignments] = useState<WorkerAssignmentRow[]>([]);
  const [availability, setAvailability] = useState<WorkerAvailabilityData | null>(null);
  const [updatingAvail, setUpdatingAvail] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [tasks, avail] = await Promise.all([
        fetchWorkerAssignments(),
        user?.id ? fetchWorkerAvailability(user.id).catch(() => null) : Promise.resolve(null),
      ]);
      setAssignments(tasks);
      setAvailability(avail);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [user?.id]);

  const handleAvailabilityChange = async (
    nextStatus: "available" | "busy" | "on_leave" | "offline",
  ) => {
    if (!user?.id || updatingAvail) return;
    setUpdatingAvail(true);
    try {
      const updated = await updateWorkerAvailabilityApi(user.id, nextStatus);
      setAvailability(updated);
      pushToast({
        title: "Duty Status Updated",
        description: `Your availability is now set to ${nextStatus.replace(/_/g, " ")}.`,
        tone: "success",
      });
    } catch (err) {
      pushToast({
        title: "Could not update status",
        description: extractApiErrorMessage(err),
        tone: "error",
      });
    } finally {
      setUpdatingAvail(false);
    }
  };

  const totalAssigned = assignments.length;
  const newlyAssigned = assignments.filter(
    (a) => a.is_active && a.complaint?.status === "assigned",
  );
  const inProgressTasks = assignments.filter(
    (a) => a.is_active && a.complaint?.status === "in_progress",
  );
  const submittedCount = assignments.filter(
    (a) => a.is_active && a.complaint?.status === "work_submitted",
  ).length;
  const returnedTasks = assignments.filter(
    (a) => a.is_active && a.complaint?.status === "returned_for_correction",
  );
  const completedCount = assignments.filter(
    (a) => a.assignment_status === "completed" || a.complaint?.status === "resolved",
  ).length;

  const completionPct =
    totalAssigned > 0 ? Math.round((completedCount / totalAssigned) * 100) : 0;

  const stats = [
    { label: "Total Assigned", value: totalAssigned },
    { label: "Pending Start", value: newlyAssigned.length },
    { label: "In Progress", value: inProgressTasks.length },
    { label: "Submitted", value: submittedCount },
    { label: "Returned", value: returnedTasks.length },
    { label: "Completed", value: completedCount },
  ];

  return (
    <PageTransition className="space-y-6">
      {/* Professional Field Operations Header + Live Duty Toggle */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-civic sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
            Field Operations Workspace
          </p>
          <h1 className="text-2xl font-bold text-navy">
            Welcome, {user?.full_name ?? "Maintenance Worker"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {availability?.specialization
              ? `Specialization: ${availability.specialization.replace(/_/g, " ")}`
              : "Review assigned repairs, navigate to sites, and capture completion photos."}
            {availability?.service_zone ? ` · Zone: ${availability.service_zone}` : ""}
          </p>
        </div>

        {/* 1-Tap Availability Switcher */}
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Radio className="h-3 w-3 text-primary" aria-hidden="true" />
            Duty Availability
          </p>
          <div className="flex flex-wrap gap-1.5">
            {AVAILABILITY_OPTIONS.map((opt) => {
              const active = availability?.availability_status === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={updatingAvail}
                  onClick={() => void handleAvailabilityChange(opt.value)}
                  className={cn(
                    "rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "border-primary bg-primary text-white shadow-civic"
                      : "border-border bg-background text-charcoal hover:border-primary/50 hover:bg-teal-soft/40",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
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
                  <Link to={`/worker/tasks/${task.id}/complete`}>Add Evidence &amp; Resubmit</Link>
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6 Task Statistics + Completion Progress Bar */}
      <section aria-label="Task statistics" className="space-y-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {isLoading
            ? Array.from({ length: 6 }).map((_, i) => (
                <Card key={i} className="p-4">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="mt-2 h-7 w-12" />
                </Card>
              ))
            : stats.map((st) => (
                <Card key={st.label} className="shadow-civic">
                  <CardHeader className="pb-1 pt-3.5">
                    <CardDescription className="text-xs font-medium">{st.label}</CardDescription>
                  </CardHeader>
                  <CardContent className="pb-3.5">
                    <div className="font-heading text-2xl font-bold text-navy">{st.value}</div>
                  </CardContent>
                </Card>
              ))}
        </div>

        {!isLoading && totalAssigned > 0 && (
          <Card className="p-4 shadow-civic">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-navy">Overall Repair Completion Progress</span>
              <span className="font-bold text-primary">
                {completionPct}% ({completedCount} of {totalAssigned} resolved)
              </span>
            </div>
            <ProgressBar value={completionPct} />
          </Card>
        )}
      </section>

      {/* Active In-Progress Work Section */}
      {inProgressTasks.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-navy">
            Active Work In Progress ({inProgressTasks.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {inProgressTasks.map((task) => {
              const mapUrl = task.complaint
                ? `https://www.openstreetmap.org/?mlat=${task.complaint.latitude}&mlon=${task.complaint.longitude}#map=17/${task.complaint.latitude}/${task.complaint.longitude}`
                : null;
              return (
                <Card key={task.id} className="border-primary/40 bg-teal-soft/20 shadow-civic">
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
                  <CardContent className="flex flex-wrap gap-2">
                    <Button size="sm" className="flex-1" asChild>
                      <Link to={`/worker/tasks/${task.id}/complete`}>
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        Submit Repair Evidence
                      </Link>
                    </Button>
                    {mapUrl && (
                      <Button size="sm" variant="outline" asChild>
                        <a href={mapUrl} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          Maps
                        </a>
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Newly Assigned Work Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-navy">
            Newly Assigned Work ({newlyAssigned.length})
          </h2>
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
          <div className="grid gap-3 md:grid-cols-2">
            {newlyAssigned.map((task) => {
              const mapUrl = task.complaint
                ? `https://www.openstreetmap.org/?mlat=${task.complaint.latitude}&mlon=${task.complaint.longitude}#map=17/${task.complaint.latitude}/${task.complaint.longitude}`
                : null;
              return (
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
                    {task.instructions && (
                      <p className="mt-1 rounded bg-muted/50 px-2.5 py-1.5 text-xs text-charcoal">
                        <strong>Instructions:</strong> {task.instructions}
                      </p>
                    )}
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    <Button size="sm" className="flex-1" asChild>
                      <Link to={`/worker/tasks/${task.id}`}>
                        Inspect &amp; Start Work
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                    {mapUrl && (
                      <Button size="sm" variant="outline" asChild>
                        <a href={mapUrl} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          Maps
                        </a>
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </PageTransition>
  );
}
