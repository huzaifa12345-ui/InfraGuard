import { useEffect, useState, type ReactNode } from "react";
import { Bell, CheckSquare, History, Home, LogOut, ShieldCheck, User } from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { useAuth } from "@/contexts/AuthContext";
import { fetchWorkerAvailability } from "@/services/workerService";
import { cn } from "@/utils/cn";

const WORKER_TABS = [
  { label: "Home", to: "/worker", end: true, icon: Home },
  { label: "Tasks", to: "/worker/tasks", end: false, icon: CheckSquare },
  { label: "History", to: "/worker/history", end: false, icon: History },
  { label: "Alerts", to: "/worker/notifications", end: false, icon: Bell },
  { label: "Profile", to: "/worker/profile", end: false, icon: User },
];

export function WorkerLayout({ children }: { children?: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [availability, setAvailability] = useState<string>("available");

  useEffect(() => {
    if (!user) return;
    fetchWorkerAvailability(user.id)
      .then((a) => setAvailability(a.availability_status))
      .catch(() => undefined);
  }, [user]);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-border bg-navy text-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4">
          <Link to="/worker" className="flex items-center gap-2 font-heading text-base font-bold">
            <ShieldCheck className="h-5 w-5 text-amber-civic" aria-hidden="true" />
            <span>InfraGuard Field</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Badge
              variant={
                availability === "available"
                  ? "success"
                  : availability === "busy"
                    ? "warning"
                    : "secondary"
              }
              dot
            >
              <span className="capitalize">{availability.replace(/_/g, " ")}</span>
            </Badge>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/20 text-white/85 hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        {children ?? <Outlet />}
      </main>

      {/* Mobile-first large touch-target bottom navigation */}
      <nav
        aria-label="Field worker navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-card shadow-civic-md md:sticky"
      >
        <div className="mx-auto grid max-w-4xl grid-cols-5">
          {WORKER_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 text-xs font-medium transition-colors",
                    isActive
                      ? "bg-teal-soft/70 text-primary"
                      : "text-muted-foreground hover:text-navy",
                  )
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
