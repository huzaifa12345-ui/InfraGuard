import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FilePlus2, LogIn, Menu, Search, ShieldCheck, UserPlus, X } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { DropdownMenu } from "@/components/ui/Dropdown";
import { cn } from "@/utils/cn";
import { env } from "@/utils/env";

interface NavItem {
  label: string;
  to: string;
  sectionId?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Home", to: "/" },
  { label: "How It Works", to: "/#how-it-works", sectionId: "how-it-works" },
  { label: "Services", to: "/#services", sectionId: "services" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleNavClick = (item: NavItem) => {
    setMobileOpen(false);
    if (item.sectionId) {
      if (location.pathname === "/") {
        const el = document.getElementById(item.sectionId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth" });
          return;
        }
      }
      navigate(`/#${item.sectionId}`);
      window.setTimeout(() => {
        document.getElementById(item.sectionId!)?.scrollIntoView({ behavior: "smooth" });
      }, 80);
      return;
    }
    navigate(item.to);
  };

  const isItemActive = (item: NavItem) => {
    if (item.sectionId) {
      return location.pathname === "/" && location.hash === `#${item.sectionId}`;
    }
    return location.pathname === item.to && !location.hash;
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 font-heading text-lg font-bold text-navy"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-navy text-white shadow-civic">
            <ShieldCheck className="h-5 w-5 text-amber-civic" aria-hidden="true" />
          </span>
          <span className="tracking-tight">{env.appName}</span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const active = isItemActive(item);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className={cn(
                  "whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-teal-soft text-primary"
                    : "text-charcoal hover:bg-muted/70 hover:text-navy",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <DropdownMenu
            triggerLabel="Login"
            align="right"
            items={[
              {
                id: "login",
                label: "Sign In",
                icon: <LogIn className="h-4 w-4 text-primary" />,
                onSelect: () => navigate("/login"),
              },
              {
                id: "register",
                label: "Citizen Registration",
                icon: <UserPlus className="h-4 w-4 text-primary" />,
                onSelect: () => navigate("/register"),
              },
              {
                id: "track",
                label: "Track Complaint",
                icon: <Search className="h-4 w-4 text-primary" />,
                onSelect: () => navigate("/track"),
              },
            ]}
          />
          <Button size="sm" asChild>
            <Link to="/citizen">
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              Report an Issue
            </Link>
          </Button>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <Button size="sm" asChild className="hidden sm:inline-flex">
            <Link to="/citizen">Report an Issue</Link>
          </Button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-primary-nav"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-input bg-card text-navy"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            id="mobile-primary-nav"
            aria-label="Mobile navigation"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-border bg-card lg:hidden"
          >
            <div className="space-y-1 px-4 py-3">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  className={cn(
                    "block w-full rounded-md px-3 py-2.5 text-left text-sm font-medium",
                    isItemActive(item)
                      ? "bg-teal-soft text-primary"
                      : "text-charcoal hover:bg-muted/70",
                  )}
                >
                  {item.label}
                </button>
              ))}
              <Link
                to="/track"
                onClick={() => setMobileOpen(false)}
                className="block rounded-md px-3 py-2.5 text-sm font-medium text-charcoal hover:bg-muted/70"
              >
                Track Complaint
              </Link>
              <Link
                to="/faq"
                onClick={() => setMobileOpen(false)}
                className="block rounded-md px-3 py-2.5 text-sm font-medium text-charcoal hover:bg-muted/70"
              >
                FAQ
              </Link>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Button variant="outline" asChild>
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    Login
                  </Link>
                </Button>
                <Button asChild>
                  <Link to="/citizen" onClick={() => setMobileOpen(false)}>
                    Report Issue
                  </Link>
                </Button>
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
