import { useEffect, useState } from "react";
import { ArrowRight, CopyCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchDuplicateAlerts, type DuplicateAlertItem } from "@/services/adminService";

export function AdminDuplicatesPage() {
  const [alerts, setAlerts] = useState<DuplicateAlertItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setAlerts(await fetchDuplicateAlerts());
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Duplicate Alerts"
        description="Inspect blocked and flagged duplicate submission attempts without auto-merging or deleting existing complaints."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Duplicate Alerts" },
        ]}
      />

      {error && <ErrorState title="Could not load duplicate alerts" message={error} onRetry={() => void load()} />}

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : alerts.length === 0 ? (
        <EmptyState
          icon={<CopyCheck className="h-5 w-5" />}
          title="No duplicate alerts logged"
          description="Blocked duplicate submission attempts evaluated by the backend ML detector will appear here."
        />
      ) : (
        <DataTable
          caption="Duplicate detection attempts"
          data={alerts}
          rowKey={(a) => a.id}
          columns={[
            {
              key: "matched",
              header: "Existing Complaint",
              render: (a) =>
                a.matched_complaint_code ? (
                  <Link
                    to={`/admin/complaints/${a.matched_complaint_code}`}
                    className="font-mono text-xs font-semibold text-primary hover:underline"
                  >
                    {a.matched_complaint_code}
                  </Link>
                ) : (
                  "—"
                ),
            },
            {
              key: "cat",
              header: "Category",
              render: (a) => (
                <span className="capitalize">
                  {(a.matched_category ?? "—").replace(/_/g, " ")}
                </span>
              ),
            },
            {
              key: "sim",
              header: "Similarity",
              render: (a) => (
                <Badge variant="warning">{(a.combined_score * 100).toFixed(0)}%</Badge>
              ),
            },
            {
              key: "dist",
              header: "Distance",
              render: (a) =>
                a.geo_distance_meters !== null ? `${a.geo_distance_meters.toFixed(1)} m` : "—",
            },
            {
              key: "status",
              header: "Existing Status",
              render: (a) =>
                a.matched_status ? <StatusBadge status={a.matched_status} /> : "—",
            },
            {
              key: "decision",
              header: "Outcome",
              render: (a) => (
                <span className="text-xs capitalize text-muted-foreground">
                  {a.resolution_decision.replace(/_/g, " ")}
                </span>
              ),
            },
            {
              key: "date",
              header: "Detected At",
              render: (a) => (a.created_at ? new Date(a.created_at).toLocaleString() : "—"),
            },
            {
              key: "inspect",
              header: "",
              align: "right",
              render: (a) =>
                a.matched_complaint_code ? (
                  <Button variant="ghost" size="sm" asChild>
                    <Link to={`/admin/complaints/${a.matched_complaint_code}`}>
                      Inspect <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                ) : null,
            },
          ]}
        />
      )}
    </PageTransition>
  );
}
