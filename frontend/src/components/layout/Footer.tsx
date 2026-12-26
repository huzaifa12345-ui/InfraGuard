import { Mail, MessageCircle, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { SectionReveal } from "@/components/common/MotionPrimitives";
import { WHATSAPP_BASE_URL, WHATSAPP_DISPLAY_NUMBER } from "@/components/public/FloatingWhatsAppButton";
import { env } from "@/utils/env";

export function Footer() {
  return (
    <footer className="border-t border-border bg-navy text-white">
      <SectionReveal className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Link to="/" className="inline-flex items-center gap-2.5 font-heading text-lg font-bold">
            <ShieldCheck className="h-5 w-5 text-amber-civic" aria-hidden="true" />
            <span>{env.appName}</span>
          </Link>
          <p className="text-sm leading-relaxed text-white/75">
            Better Roads. Cleaner Drainage. Stronger Communities. A centralized civic platform for
            transparent infrastructure reporting, maintenance dispatch, and verified repairs.
          </p>
        </div>

        <div>
          <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-amber-civic">
            Quick Links
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-white/80">
            <li>
              <Link to="/" className="transition-colors hover:text-white">
                Home
              </Link>
            </li>
            <li>
              <Link to="/about" className="transition-colors hover:text-white">
                About InfraGuard
              </Link>
            </li>
            <li>
              <Link to="/track" className="transition-colors hover:text-white">
                Track Complaint
              </Link>
            </li>
            <li>
              <Link to="/faq" className="transition-colors hover:text-white">
                FAQ
              </Link>
            </li>
            <li>
              <Link to="/contact" className="transition-colors hover:text-white">
                Contact
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-amber-civic">
            Reporting Services
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-white/80">
            <li>
              <Link to="/citizen" className="transition-colors hover:text-white">
                Road Damage &amp; Potholes
              </Link>
            </li>
            <li>
              <Link to="/citizen" className="transition-colors hover:text-white">
                Blocked Drains &amp; Waterlogging
              </Link>
            </li>
            <li>
              <Link to="/citizen" className="transition-colors hover:text-white">
                Broken Covers &amp; Street Safety
              </Link>
            </li>
            <li>
              <Link to="/login" className="transition-colors hover:text-white">
                Staff &amp; Citizen Login
              </Link>
            </li>
            <li>
              <Link to="/register" className="transition-colors hover:text-white">
                Citizen Registration
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-amber-civic">
            Contact &amp; Support
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm text-white/80">
            <li>
              <a
                href={`${WHATSAPP_BASE_URL}?text=${encodeURIComponent("Hello InfraGuard Support")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 transition-colors hover:text-white"
              >
                <MessageCircle className="h-4 w-4 text-amber-civic" aria-hidden="true" />
                <span>WhatsApp: {WHATSAPP_DISPLAY_NUMBER}</span>
              </a>
            </li>
            <li className="inline-flex items-center gap-2">
              <Mail className="h-4 w-4 text-amber-civic" aria-hidden="true" />
              <span>support@infraguard.example</span>
            </li>
          </ul>
        </div>
      </SectionReveal>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-4 text-xs text-white/65 sm:flex-row sm:px-6">
          <span>
            &copy; {new Date().getFullYear()} {env.appName}. All rights reserved.
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/privacy" className="transition-colors hover:text-white">
              Privacy Policy
            </Link>
            <Link to="/terms" className="transition-colors hover:text-white">
              Terms &amp; Conditions
            </Link>
            <Link to="/design-system" className="transition-colors hover:text-white">
              Design System
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
