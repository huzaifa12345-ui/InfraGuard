import { useEffect, useMemo, useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Badge,
  Button,
  DataTable,
  DatePicker,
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
import { fetchAdminComplaints, type AdminComplaintRow } from "@/services/adminService";

const PAGE_SIZE = 8;

export function AdminComplaintsPage() {
  const [rows, setRows] = useState<AdminComplaintRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest">("newest");
  const [page, setPage] = useState(1);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setRows(await fetchAdminComplaints({ limit: 100 }));
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const clearFilters = () => {
    setSearch("");
    setCategory("all");
    setStatus("all");
    setPriority("all");
    setDateFrom("");
    setSortBy("newest");
    setPage(1);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (category !== "all" && r.category !== category) return false;
      if (status !== "all" && r.status !== status) return false;
      if (priority !== "all" && r.priority !== priority) return false;
      if (dateFrom && r.created_at && r.created_at.slice(0, 10) < dateFrom) return false;
      if (
        q &&
        !r.complaint_code.toLowerCase().includes(q) &&
        !r.title.toLowerCase().includes(q) &&
        !(r.citizen_name ?? "").toLowerCase().includes(q) &&
        !(r.address ?? "").toLowerCase().includes(q)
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
  }, [rows, search, category, status, priority, dateFrom, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Application Box"
        description="Central complaint triage queue for reviewing, prioritizing, and tracking all citizen submissions."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Application Box" },
        ]}
        actions={
          <Button variant="outline" size="sm" onClick={clearFilters}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Clear Filters
          </Button>
        }
      />

      {error && <ErrorState title="Could not load complaints" message={error} onRetry={() => void load()} />}

      <div className="grid gap-3 rounded-lg border bg-card p-4 shadow-civic sm:grid-cols-2 lg:grid-cols-6">
        <SearchInput
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          onClear={() => setSearch("")}
          placeholder="Search ID, citizen, address..."
          aria-label="Search complaints"
        />
        <Select
          aria-label="Category filter"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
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
          aria-label="Status filter"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Statuses" },
            { value: "pending", label: "Pending" },
            { value: "approved", label: "Approved" },
            { value: "assigned", label: "Assigned" },
            { value: "in_progress", label: "In Progress" },
            { value: "work_submitted", label: "Work Submitted" },
            { value: "returned_for_correction", label: "Returned" },
            { value: "resolved", label: "Resolved" },
            { value: "rejected", label: "Rejected" },
          ]}
        />
        <Select
          aria-label="Priority filter"
          value={priority}
          onChange={(e) => {
            setPriority(e.target.value);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Priorities" },
            { value: "low", label: "Low" },
            { value: "medium", label: "Medium" },
            { value: "high", label: "High" },
            { value: "critical", label: "Critical" },
          ]}
        />
        <DatePicker
          aria-label="Submitted from date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
        />
        <Select
          aria-label="Sort order"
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
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No complaints match your filters"
          description="Try clearing filters or wait for new citizen reports."
          actionLabel="Clear Filters"
          onAction={clearFilters}
        />
      ) : (
        <div className="space-y-4">
          <DataTable
            caption="Admin complaint application box"
            data={paged}
            rowKey={(r) => r.complaint_code}
            columns={[
              {
                key: "code",
                header: "Complaint ID",
                render: (r) => (
                  <Link
                    to={`/admin/complaints/${r.complaint_code}`}
                    className="font-mono text-xs font-semibold text-primary hover:underline"
                  >
                    {r.complaint_code}
                  </Link>
                ),
              },
              {
                key: "citizen",
                header: "Citizen",
                render: (r) => <span className="text-sm text-navy">{r.citizen_name || `User #${r.citizen_id}`}</span>,
              },
              {
                key: "category",
                header: "Category",
                render: (r) => <span className="capitalize">{r.category.replace(/_/g, " ")}</span>,
              },
              {
                key: "issue",
                header: "Issue Type",
                render: (r) => <span className="capitalize text-xs">{r.issue_type.replace(/_/g, " ")}</span>,
              },
              {
                key: "location",
                header: "Location",
                render: (r) => (
                  <span className="block max-w-[160px] truncate text-xs text-muted-foreground">
                    {r.address || r.ward_or_zone || `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`}
                  </span>
                ),
              },
              {
                key: "date",
                header: "Date",
                render: (r) => (r.created_at ? new Date(r.created_at).toLocaleDateString() : "—"),
              },
              {
                key: "priority",
                header: "Priority",
                render: (r) => (
                  <Badge
                    variant={
                      r.priority === "critical" || r.priority === "high"
                        ? "destructive"
                        : r.priority === "medium"
                          ? "warning"
                          : "secondary"
                    }
                  >
                    {r.priority}
                  </Badge>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (r) => <StatusBadge status={r.status} />,
              },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                render: (r) => (
                  <Button variant="outline" size="sm" asChild>
                    <Link to={`/admin/complaints/${r.complaint_code}`}>
                      Review <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                ),
              },
            ]}
          />
          {totalPages > 1 && (
            <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />
          )}
        </div>
      )}
    </PageTransition>
  );
}
