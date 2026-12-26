import { useEffect, useState } from "react";
import { ArrowRight, Bell, CheckCircle2, Clock, FilePlus2, ListChecks, Search } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  fetchMyComplaints,
  fetchMyNotifications,
  type CitizenComplaint,
  type CitizenNotification,
} from "@/services/citizenService";

export function CitizenOverviewPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [notifications, setNotifications] = useState<CitizenNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [cData, nData] = await Promise.all([
        fetchMyComplaints({ limit: 50 }),
        fetchMyNotifications(false),
      ]);
      setComplaints(cData);
      setNotifications(nData);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const totalReports = complaints.length;
  const pendingReports = complaints.filter((c) => c.status === "pending").length;
  const inProgressReports = complaints.filter((c) =>
    ["approved", "assigned", "in_progress", "work_submitted", "returned_for_correction"].includes(
      c.status,
    ),
  ).length;
  const resolvedReports = complaints.filter((c) => c.status === "resolved").length;

  const recentComplaints = complaints.slice(0, 4);
  const recentNotifications = notifications.slice(0, 4);

  return (
    <PageTransition className="space-y-8">
      <PageHeader
        title={`Welcome, ${user?.full_name ?? "Citizen"}`}
        description="Report road damage or drainage problems, track maintenance progress, and stay updated on verified repairs."
        breadcrumbs={[{ label: "Home", to: "/" }, { label: "Citizen Dashboard" }]}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/citizen/track">
                <Search className="h-4 w-4" aria-hidden="true" />
                Track Complaint
              </Link>
            </Button>
            <Button asChild>
              <Link to="/citizen/report">
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                Report an Issue
              </Link>
            </Button>
          </>
        }
      />

      {error && <ErrorState title="Could not load dashboard data" message={error} onRetry={() => void loadOverview()} />}

      {/* Database-Driven Summary Stats */}
      <section aria-label="Your complaint statistics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Reports", value: totalReports, icon: ListChecks, tone: "text-navy" },
          { label: "Pending Review", value: pendingReports, icon: Clock, tone: "text-charcoal" },
          { label: "In Progress", value: inProgressReports, icon: FilePlus2, tone: "text-amber-dark" },
          { label: "Resolved", value: resolvedReports, icon: CheckCircle2, tone: "text-primary" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="shadow-civic">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs font-medium uppercase tracking-wider">
                  {stat.label}
                </CardDescription>
                <Icon className={`h-4 w-4 ${stat.tone}`} aria-hidden="true" />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-8 w-16" />
                ) : (
                  <div className="font-heading text-3xl font-bold text-navy">{stat.value}</div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* Recent Complaints + Recent Notifications */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="shadow-civic lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Complaints</CardTitle>
              <CardDescription>Your latest reported road and drainage issues</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/citizen/complaints">
                View All <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : recentComplaints.length === 0 ? (
              <EmptyState
                title="No complaints submitted yet"
                description="Spotted a pothole or blocked drain? Submit your first report in a few simple steps."
                actionLabel="Report an Issue"
                onAction={() => navigate("/citizen/report")}
              />
            ) : (
              <ul className="divide-y divide-border">
                {recentComplaints.map((c) => (
                  <li key={c.complaint_code} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      to={`/citizen/complaints/${c.complaint_code}`}
                      className="flex flex-col gap-2 rounded-md p-2 transition-colors hover:bg-background sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-primary">
                          {c.complaint_code}
                        </p>
                        <p className="truncate text-sm font-medium text-navy">{c.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.address || c.ward_or_zone || "Pinned on map"}
                        </p>
                      </div>
                      <StatusBadge status={c.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-civic lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
                Recent Notifications
              </CardTitle>
              <CardDescription>Live updates on your reports</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/citizen/notifications">View All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : recentNotifications.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                You have no notifications yet. Updates appear here as your complaints progress.
              </p>
            ) : (
              <ul className="space-y-3">
                {recentNotifications.map((note) => (
                  <li
                    key={note.id}
                    className={`rounded-md border p-3 text-sm ${
                      note.is_read ? "bg-background/50" : "border-primary/30 bg-teal-soft/40"
                    }`}
                  >
                    <p className="font-semibold text-navy">{note.title}</p>
                    <p className="mt-0.5 text-xs text-charcoal">{note.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
