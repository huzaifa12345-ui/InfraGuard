import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Calendar, MapPin } from "lucide-react";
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
  Pagination,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchWorkerAssignments, type WorkerAssignmentRow } from "@/services/workerService";

const PAGE_SIZE = 5;

export function WorkerTasksPage() {
  const [tasks, setTasks] = useState<WorkerAssignmentRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest">("newest");
  const [page, setPage] = useState(1);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setTasks(await fetchWorkerAssignments());
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      const c = t.complaint;
      if (!c) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (categoryFilter !== "all" && c.category !== categoryFilter) return false;
      if (
        q &&
        !c.complaint_code.toLowerCase().includes(q) &&
        !c.title.toLowerCase().includes(q) &&
        !(c.address ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    list.sort((a, b) => {
      const da = a.created_at ? new Date(a.created_at).getTime() : 0;
      const db = b.created_at ? new Date(b.created_at).getTime() : 0;
      return sortBy === "newest" ? db - da : da - db;
    });
    return list;
  }, [tasks, search, statusFilter, categoryFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <PageTransition className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-navy">My Assigned Applications</h1>
        <p className="text-sm text-muted-foreground">
          All maintenance tasks assigned to your account. Tap any card to inspect details or update progress.
        </p>
      </div>

      {error && <ErrorState title="Could not load assigned tasks" message={error} onRetry={() => void load()} />}

      <div className="grid gap-2.5 rounded-lg border bg-card p-3.5 shadow-civic sm:grid-cols-2">
        <SearchInput
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          onClear={() => setSearch("")}
          placeholder="Search complaint ID or address..."
          aria-label="Search assigned tasks"
        />
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Statuses" },
            { value: "assigned", label: "Assigned" },
            { value: "in_progress", label: "In Progress" },
            { value: "work_submitted", label: "Work Submitted" },
            { value: "returned_for_correction", label: "Returned for Correction" },
            { value: "resolved", label: "Resolved" },
          ]}
        />
        <Select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Categories" },
            { value: "road_repair", label: "Road Repair" },
            { value: "drainage", label: "Drainage" },
            { value: "other", label: "Other" },
          ]}
        />
        <Select
          aria-label="Sort tasks"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "newest" | "oldest")}
          options={[
            { value: "newest", label: "Newest Assigned" },
            { value: "oldest", label: "Oldest Assigned" },
          ]}
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No assigned tasks found"
          description="Try adjusting your search or filters."
        />
      ) : (
        <div className="space-y-3">
          {paged.map((task) => {
            const c = task.complaint!;
            return (
              <Card key={task.id} className="shadow-civic">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-primary">
                      {c.complaint_code}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={
                          c.priority === "critical" || c.priority === "high"
                            ? "destructive"
                            : "warning"
                        }
                      >
                        {c.priority}
                      </Badge>
                      <StatusBadge status={c.status} />
                    </div>
                  </div>
                  <CardTitle className="text-base">{c.title}</CardTitle>
                  <CardDescription className="line-clamp-2 text-xs text-charcoal">
                    {c.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span className="capitalize">{c.category.replace(/_/g, " ")}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      {c.address || c.ward_or_zone || `${c.latitude.toFixed(4)}, ${c.longitude.toFixed(4)}`}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Assigned {task.created_at ? new Date(task.created_at).toLocaleDateString() : "—"}
                    </span>
                  </div>

                  <Button size="lg" variant="outline" className="w-full justify-between" asChild>
                    <Link to={`/worker/tasks/${task.id}`}>
                      <span>View Task &amp; Actions</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}

          {totalPages > 1 && (
            <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />
          )}
        </div>
      )}
    </PageTransition>
  );
}
