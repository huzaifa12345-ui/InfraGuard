import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { AdminAnalyticsCharts } from "@/components/charts/AdminAnalyticsCharts";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  DatePicker,
  ErrorState,
  PageHeader,
  Skeleton,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchAdminOverview, type AdminOverviewData } from "@/services/adminService";

export function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async (start = startDate, end = endDate) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOverview({
        start_date: start || undefined,
        end_date: end || undefined,
      });
      setData(res);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData("", "");
  }, []);

  const kpis = data
    ? [
        { label: "Total Complaints", value: data.counts.total_complaints },
        { label: "Pending", value: data.counts.pending },
        { label: "Approved", value: data.counts.approved },
        { label: "Assigned", value: data.counts.assigned },
        { label: "In Progress", value: data.counts.in_progress },
        { label: "Work Submitted", value: data.counts.work_submitted },
        { label: "Resolved", value: data.counts.resolved },
        { label: "Rejected", value: data.counts.rejected },
        { label: "Total Workers", value: data.counts.total_workers },
        { label: "Available Workers", value: data.counts.available_workers },
      ]
    : [];

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Operations Overview"
        description="Live database-driven infrastructure metrics, worker capacity, and performance trends."
        breadcrumbs={[{ label: "Home", to: "/" }, { label: "Admin" }, { label: "Overview" }]}
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      {/* Date Range Filter Bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4 shadow-civic">
        <div className="w-full sm:w-44">
          <label htmlFor="overview-start" className="mb-1 block text-xs font-medium text-navy">
            Start Date
          </label>
          <DatePicker
            id="overview-start"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-44">
          <label htmlFor="overview-end" className="mb-1 block text-xs font-medium text-navy">
            End Date
          </label>
          <DatePicker
            id="overview-end"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
        <Button size="sm" onClick={() => void loadData(startDate, endDate)}>
          Apply Range
        </Button>
        {(startDate || endDate) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setStartDate("");
              setEndDate("");
              void loadData("", "");
            }}
          >
            Clear
          </Button>
        )}
      </div>

      {error && <ErrorState title="Could not load overview" message={error} onRetry={() => void loadData()} />}

      {/* 10 Required Live KPI Cards */}
      <section aria-label="Operational KPIs" className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {isLoading
          ? Array.from({ length: 10 }).map((_, i) => (
              <Card key={i} className="p-4">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="mt-2 h-8 w-14" />
              </Card>
            ))
          : kpis.map((item) => (
              <Card key={item.label} className="shadow-civic">
                <CardHeader className="pb-1 pt-4">
                  <CardDescription className="text-xs font-medium">{item.label}</CardDescription>
                </CardHeader>
                <CardContent className="pb-4">
                  <div className="font-heading text-2xl font-bold text-navy">{item.value}</div>
                </CardContent>
              </Card>
            ))}
      </section>

      {data && <AdminAnalyticsCharts charts={data.charts} />}
    </PageTransition>
  );
}
