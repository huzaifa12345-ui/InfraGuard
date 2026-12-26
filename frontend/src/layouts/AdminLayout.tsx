import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BarChart3,
  Bell,
  CheckCircle2,
  ClipboardList,
  CopyCheck,
  FileText,
  HardHat,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { sidebarDrawerVariants } from "@/utils/animations";
import { cn } from "@/utils/cn";

const ADMIN_NAV = [
  { label: "Overview", to: "/admin", end: true, icon: LayoutDashboard },
  { label: "Application Box", to: "/admin/complaints", end: false, icon: ClipboardList },
  { label: "Duplicate Alerts", to: "/admin/duplicates", end: false, icon: CopyCheck },
  { label: "Worker Management", to: "/admin/workers", end: false, icon: HardHat },
  { label: "Assignments", to: "/admin/assignments", end: false, icon: UserCheck },
  { label: "Verification", to: "/admin/verification", end: false, icon: CheckCircle2 },
  { label: "Infrastructure Map", to: "/admin/map", end: false, icon: MapPin },
  { label: "Notifications", to: "/admin/notifications", end: false, icon: Bell },
  { label: "Analytics", to: "/admin/analytics", end: false, icon: BarChart3 },
  { label: "Reports", to: "/admin/reports", end: false, icon: FileText },
  { label: "Settings", to: "/admin/settings", end: false, icon: Settings },
];

export function AdminLayout({ children }: { children?: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickCode, setQuickCode] = useState("");
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const code = quickCode.trim().toUpperCase();
    if (!code) return;
    setQuickCode("");
    navigate(`/admin/complaints/${encodeURIComponent(code)}`);
  };

  const navContent = (
    <div className="flex h-full flex-col bg-navy text-white">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <Link to="/" className="flex items-center gap-2.5 font-heading text-base font-bold">
          <ShieldCheck className="h-5 w-5 text-amber-civic" aria-hidden="true" />
          <span>InfraGuard Admin</span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
          className="rounded p-1 text-white/75 hover:bg-white/10 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Administrator sidebar" className="flex-1 space-y-1 overflow-y-auto p-3">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-white"
                    : "text-white/80 hover:bg-white/10 hover:text-white",
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 text-xs text-white/75">
        <p className="truncate font-semibold text-white">{user?.full_name ?? "Administrator"}</p>
        <p className="truncate text-white/60">{user?.email}</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation"
          >
            <div onClick={() => setSidebarOpen(false)} className="fixed inset-0 bg-navy/50" />
            <motion.aside
              variants={sidebarDrawerVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="relative z-10 w-64 max-w-[82vw]"
            >
              {navContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin sidebar"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-input bg-card text-navy lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleQuickJump} className="hidden items-center sm:flex">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value)}
                  placeholder="Jump to IG-2026-00001..."
                  aria-label="Jump to complaint ID"
                  className="h-9 w-56 rounded-md border border-input bg-background pl-8 pr-3 text-xs text-charcoal outline-none focus:border-primary"
                />
              </div>
            </form>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" asChild>
              <Link to="/admin/notifications" aria-label="Admin notifications">
                <Bell className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link to="/admin/settings">{user?.full_name ?? "Admin"}</Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleLogout()}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
}
