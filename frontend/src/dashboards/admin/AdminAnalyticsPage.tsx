import { useEffect, useState } from "react";
import { AdminAnalyticsCharts } from "@/components/charts/AdminAnalyticsCharts";
import { PageTransition } from "@/components/common/MotionPrimitives";
import { Button, DatePicker, ErrorState, PageHeader, Skeleton } from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchAdminOverview, type AdminOverviewData } from "@/services/adminService";

export function AdminAnalyticsPage() {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (s = startDate, e = endDate) => {
    setIsLoading(true);
    setError(null);
    try {
      setData(await fetchAdminOverview({ start_date: s || undefined, end_date: e || undefined }));
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load("", "");
  }, []);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Infrastructure Analytics"
        description="Real-time operational charts for road vs drainage volume, resolution efficiency, and worker workload."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Analytics" },
        ]}
      />

      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4 shadow-civic">
        <div className="w-full sm:w-44">
          <label htmlFor="an-start" className="mb-1 block text-xs font-medium text-navy">
            Start Date
          </label>
          <DatePicker id="an-start" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div className="w-full sm:w-44">
          <label htmlFor="an-end" className="mb-1 block text-xs font-medium text-navy">
            End Date
          </label>
          <DatePicker id="an-end" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <Button size="sm" onClick={() => void load(startDate, endDate)}>
          Filter Analytics
        </Button>
      </div>

      {error && <ErrorState title="Analytics unavailable" message={error} onRetry={() => void load()} />}
      {isLoading ? <Skeleton className="h-80 w-full" /> : data && <AdminAnalyticsCharts charts={data.charts} />}
    </PageTransition>
  );
}
