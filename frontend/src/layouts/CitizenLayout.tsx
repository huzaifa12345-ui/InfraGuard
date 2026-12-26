import { useState, type ReactNode } from "react";
import {
  Bell,
  FilePlus2,
  Home,
  ListChecks,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/utils/cn";

const CITIZEN_NAV = [
  { label: "Overview", to: "/citizen", end: true, icon: Home },
  { label: "Report Issue", to: "/citizen/report", end: false, icon: FilePlus2 },
  { label: "My Complaints", to: "/citizen/complaints", end: false, icon: ListChecks },
  { label: "Track", to: "/citizen/track", end: false, icon: Search },
  { label: "Notifications", to: "/citizen/notifications", end: false, icon: Bell },
  { label: "Profile", to: "/citizen/profile", end: false, icon: User },
];

export function CitizenLayout({ children }: { children?: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2 font-heading text-base font-bold text-navy">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-navy text-white">
              <ShieldCheck className="h-4 w-4 text-amber-civic" aria-hidden="true" />
            </span>
            <span>InfraGuard</span>
            <span className="hidden rounded bg-teal-soft px-2 py-0.5 text-xs font-medium text-primary sm:inline">
              Citizen
            </span>
          </Link>

          <nav aria-label="Citizen navigation" className="hidden items-center gap-1 lg:flex">
            {CITIZEN_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-teal-soft text-primary"
                        : "text-charcoal hover:bg-muted/70 hover:text-navy",
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Button size="sm" asChild>
              <Link to="/citizen/report">
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Report Issue</span>
                <span className="sm:hidden">Report</span>
              </Link>
            </Button>
            {user && (
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => void handleLogout()}
                aria-label="Sign out"
                title="Sign out"
                className="hidden lg:inline-flex"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle citizen navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-input bg-card text-navy lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav aria-label="Citizen mobile navigation" className="border-t bg-card px-4 py-3 lg:hidden">
            <div className="space-y-1">
              {CITIZEN_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium",
                        isActive ? "bg-teal-soft text-primary" : "text-charcoal hover:bg-muted/70",
                      )
                    }
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </NavLink>
                );
              })}
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleLogout();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-sm font-medium text-destructive hover:bg-danger-soft"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign Out ({user.full_name})
                </button>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children ?? <Outlet />}</main>
    </div>
  );
}
