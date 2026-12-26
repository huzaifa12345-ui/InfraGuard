import { useEffect, useMemo, useState } from "react";
import { History } from "lucide-react";
import { Link } from "react-router-dom";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Badge,
  DataTable,
  EmptyState,
  ErrorState,
  Select,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchWorkerAssignments, type WorkerAssignmentRow } from "@/services/workerService";

export function WorkerHistoryPage() {
  const [rows, setRows] = useState<WorkerAssignmentRow[]>([]);
  const [filter, setFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setRows(await fetchWorkerAssignments());
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (filter === "completed") return r.assignment_status === "completed";
        if (filter === "active") return r.is_active;
        if (filter === "returned") return r.complaint?.status === "returned_for_correction";
        return true;
      }),
    [rows, filter],
  );

  return (
    <PageTransition className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy">Work History</h1>
          <p className="text-sm text-muted-foreground">
            Timeline of all maintenance tasks assigned to you and their verification outcomes.
          </p>
        </div>
        <div className="w-full sm:w-48">
          <Select
            aria-label="Filter work history"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            options={[
              { value: "all", label: "All Records" },
              { value: "active", label: "Active Tasks" },
              { value: "completed", label: "Completed & Verified" },
              { value: "returned", label: "Returned for Correction" },
            ]}
          />
        </div>
      </div>

      {error && <ErrorState title="Could not load work history" message={error} onRetry={() => void load()} />}

      {isLoading ? (
        <Skeleton className="h-44 w-full" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="No work history records"
          description="Your completed and active field maintenance assignments appear here."
        />
      ) : (
        <DataTable
          caption="Worker task history"
          data={filtered}
          rowKey={(r) => r.id}
          columns={[
            {
              key: "code",
              header: "Complaint ID",
              render: (r) => (
                <Link
                  to={`/worker/tasks/${r.id}`}
                  className="font-mono text-xs font-semibold text-primary hover:underline"
                >
                  {r.complaint?.complaint_code ?? `#${r.complaint_id}`}
                </Link>
              ),
            },
            {
              key: "issue",
              header: "Issue Type",
              render: (r) => (
                <span className="capitalize">
                  {(r.complaint?.issue_type ?? "other").replace(/_/g, " ")}
                </span>
              ),
            },
            {
              key: "assigned",
              header: "Assigned",
              render: (r) => (r.created_at ? new Date(r.created_at).toLocaleDateString() : "—"),
            },
            {
              key: "started",
              header: "Started",
              render: (r) => (r.started_at ? new Date(r.started_at).toLocaleDateString() : "—"),
            },
            {
              key: "status",
              header: "Verification / Status",
              render: (r) =>
                r.complaint ? (
                  <StatusBadge status={r.complaint.status} />
                ) : (
                  <Badge variant="secondary">{r.assignment_status}</Badge>
                ),
            },
            {
              key: "completed",
              header: "Completed",
              render: (r) => (r.completed_at ? new Date(r.completed_at).toLocaleDateString() : "—"),
            },
          ]}
        />
      )}
    </PageTransition>
  );
}
