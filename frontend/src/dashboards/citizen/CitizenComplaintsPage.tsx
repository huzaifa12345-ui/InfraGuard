import { useEffect, useMemo, useState } from "react";
import { ArrowRight, FilePlus2 } from "lucide-react";
import { Link } from "react-router-dom";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchMyComplaints, type CitizenComplaint } from "@/services/citizenService";

const PAGE_SIZE = 6;

export function CitizenComplaintsPage() {
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest">("newest");
  const [page, setPage] = useState(1);

  const loadComplaints = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchMyComplaints({ limit: 100 });
      setComplaints(data);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadComplaints();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = complaints.filter((c) => {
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
  }, [complaints, search, statusFilter, categoryFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="My Complaints"
        description="Search, filter, and inspect every road or drainage issue you have reported."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Citizen", to: "/citizen" },
          { label: "My Complaints" },
        ]}
        actions={
          <Button asChild>
            <Link to="/citizen/report">
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              New Complaint
            </Link>
          </Button>
        }
      />

      {error && <ErrorState title="Could not load complaints" message={error} onRetry={() => void loadComplaints()} />}

      <div className="grid gap-3 rounded-lg border bg-card p-4 shadow-civic sm:grid-cols-2 lg:grid-cols-4">
        <SearchInput
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          onClear={() => {
            setSearch("");
            setPage(1);
          }}
          placeholder="Search ID, title, or address..."
          aria-label="Search my complaints"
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
            { value: "pending", label: "Pending" },
            { value: "approved", label: "Approved" },
            { value: "assigned", label: "Assigned" },
            { value: "in_progress", label: "In Progress" },
            { value: "work_submitted", label: "Work Submitted" },
            { value: "resolved", label: "Resolved" },
            { value: "rejected", label: "Rejected" },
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
            { value: "other", label: "Other Infrastructure" },
          ]}
        />

        <Select
          aria-label="Sort complaints"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "newest" | "oldest")}
          options={[
            { value: "newest", label: "Newest First" },
            { value: "oldest", label: "Oldest First" },
          ]}
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching complaints"
          description="Adjust your filters or submit a new infrastructure report."
        />
      ) : (
        <div className="space-y-4">
          <DataTable
            caption="Citizen submitted complaints"
            data={pageRows}
            rowKey={(r) => r.complaint_code}
            columns={[
              {
                key: "code",
                header: "Complaint ID",
                render: (r) => (
                  <Link
                    to={`/citizen/complaints/${r.complaint_code}`}
                    className="font-mono text-xs font-semibold text-primary hover:underline"
                  >
                    {r.complaint_code}
                  </Link>
                ),
              },
              {
                key: "title",
                header: "Issue",
                render: (r) => (
                  <div className="max-w-[220px] truncate font-medium text-navy">{r.title}</div>
                ),
              },
              {
                key: "category",
                header: "Category",
                render: (r) => <span className="capitalize">{r.category.replace(/_/g, " ")}</span>,
              },
              {
                key: "location",
                header: "Location",
                render: (r) => (
                  <span className="max-w-[180px] truncate block text-xs text-muted-foreground">
                    {r.address || r.ward_or_zone || `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`}
                  </span>
                ),
              },
              {
                key: "created",
                header: "Submitted",
                render: (r) =>
                  r.created_at ? new Date(r.created_at).toLocaleDateString() : "—",
              },
              {
                key: "status",
                header: "Status",
                render: (r) => <StatusBadge status={r.status} />,
              },
              {
                key: "action",
                header: "",
                align: "right",
                render: (r) => (
                  <Button variant="ghost" size="sm" asChild>
                    <Link to={`/citizen/complaints/${r.complaint_code}`}>
                      Details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                ),
              },
            ]}
          />

          {totalPages > 1 && (
            <Pagination
              currentPage={safePage}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          )}
        </div>
      )}
    </PageTransition>
  );
}
