/**
 * InfraGuard — Core UI Motion, Sticky Header, Count-Up Stats & Interactive Controls
 * Respects prefers-reduced-motion and never hides essential content if JS fails.
 */
document.addEventListener("DOMContentLoaded", () => {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }

  // Sticky Header Scroll Elevation
  const header = document.querySelector(".ig-header");
  if (header) {
    const onScroll = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 12);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // Back to Top Button
  const backToTop = document.getElementById("ig-back-to-top");
  if (backToTop) {
    backToTop.addEventListener("click", (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // Accessible Password Visibility Toggles
  document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const selector = btn.getAttribute("data-toggle-password");
      const input = selector ? document.querySelector(selector) : null;
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      btn.setAttribute("aria-pressed", String(!showing));
      btn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    });
  });

  // Form Submit Loading States
  document.querySelectorAll("[data-ig-loading-form]").forEach((form) => {
    form.addEventListener("submit", () => {
      const btn = form.querySelector('button[type="submit"]');
      if (!btn || btn.disabled) return;
      const loadingText = btn.getAttribute("data-loading-text");
      if (loadingText) {
        btn.disabled = true;
        btn.textContent = loadingText;
      }
    });
  });

  // Efficient Database-Backed Unread Notification Polling (only while tab is visible)
  const bellEl = document.getElementById("ig-nav-bell");
  const bellBadge = document.getElementById("ig-nav-bell-badge");
  if (bellEl && bellBadge) {
    const pollUrl = bellEl.getAttribute("data-poll-url");
    async function refreshUnreadCount() {
      if (document.visibilityState !== "visible" || !pollUrl) return;
      try {
        const res = await fetch(pollUrl, { headers: { Accept: "application/json" } });
        if (!res.ok) return;
        const data = await res.json();
        const count = Number(data.unread_count || 0);
        bellBadge.textContent = String(count);
        bellBadge.hidden = count <= 0;
      } catch (_err) {}
    }
    setInterval(refreshUnreadCount, 45000);
  }

  // Global Offline / Network Unavailable Detection
  const offlineBanner = document.getElementById("ig-offline-banner");
  if (offlineBanner) {
    const syncNetworkState = () => {
      offlineBanner.hidden = navigator.onLine !== false;
    };
    syncNetworkState();
    window.addEventListener("offline", syncNetworkState);
    window.addEventListener("online", syncNetworkState);
  }

  // Interactive Smartphone Demo Step Switcher (optional, non-blocking)
  const phoneSteps = document.querySelectorAll("[data-phone-step]");
  const phoneScreens = document.querySelectorAll("[data-phone-screen]");
  phoneSteps.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-phone-step");
      phoneSteps.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("btn-emerald", active);
        b.classList.toggle("btn-outline-forest", !active);
        b.setAttribute("aria-pressed", String(active));
      });
      phoneScreens.forEach((s) => {
        s.hidden = s.getAttribute("data-phone-screen") !== target;
      });
    });
  });

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReducedMotion) return;

  // Subtle Count-Up Animation for DB-Derived Statistics
  const counters = document.querySelectorAll("[data-count-target]");
  if (counters.length && "IntersectionObserver" in window) {
    const counterObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          const target = parseFloat(el.getAttribute("data-count-target") || "0");
          const suffix = el.getAttribute("data-count-suffix") || "";
          const decimals = parseInt(el.getAttribute("data-count-decimals") || "0", 10);
          if (target <= 0) {
            counterObs.unobserve(el);
            return;
          }
          const start = performance.now();
          const duration = 800;
          function tick(now) {
            const progress = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            const val = target * eased;
            el.textContent = (decimals > 0 ? val.toFixed(decimals) : Math.round(val)) + suffix;
            if (progress < 1) requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
          counterObs.unobserve(el);
        });
      },
      { threshold: 0.4 }
    );
    counters.forEach((c) => counterObs.observe(c));
  }

  // GSAP ScrollTrigger Staggered Entrances (progressive enhancement)
  if (window.gsap) {
    if (window.ScrollTrigger) {
      window.gsap.registerPlugin(window.ScrollTrigger);
    }
    document.querySelectorAll("[data-ig-reveal]").forEach((el, idx) => {
      window.gsap.from(el, {
        y: 20,
        opacity: 0,
        duration: 0.55,
        delay: Math.min((idx % 4) * 0.06, 0.24),
        ease: "power2.out",
        clearProps: "transform,opacity",
        scrollTrigger: window.ScrollTrigger
          ? { trigger: el, start: "top 92%", once: true }
          : undefined,
      });
    });
  }
});
