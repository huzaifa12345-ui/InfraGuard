/**
 * InfraGuard — Accessible Public Issue Map (Leaflet + OpenStreetMap + List Alternative)
 * Privacy-safe: neighborhood-rounded coordinates, zero citizen PII, explicit demo badges.
 */
(function initPublicIssueMap() {
  const mapEl = document.getElementById("ig-public-map");
  const listEl = document.getElementById("ig-map-list-view");
  const statusEl = document.getElementById("ig-map-status");
  const categorySelect = document.getElementById("map-filter-category");
  const statusSelect = document.getElementById("map-filter-status");
  const modeMapBtn = document.getElementById("btn-view-map");
  const modeListBtn = document.getElementById("btn-view-list");

  if (!mapEl) return;

  const endpoint = mapEl.getAttribute("data-endpoint") || "/api/public/map-issues";
  let map = null;
  let markerLayer = null;

  if (typeof window.L !== "undefined") {
    map = window.L.map("ig-public-map", { scrollWheelZoom: false }).setView([31.5204, 74.3587], 13);
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    }).addTo(map);
    markerLayer = window.L.layerGroup().addTo(map);
  }

  function markerColor(issue) {
    if (issue.status === "Resolved") return "#087F5B";
    if (issue.service_group === "drainage") return "#2563EB";
    if (["In Progress", "Assigned", "Accepted", "Awaiting Verification"].includes(issue.status)) {
      return "#F59E0B";
    }
    return "#DC2626";
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setStatus(message, tone) {
    if (!statusEl) return;
    statusEl.className = "small mb-3 " + (tone || "text-slate");
    statusEl.textContent = message;
  }

  function renderList(issues) {
    if (!listEl) return;
    if (!issues.length) {
      listEl.innerHTML =
        '<div class="p-4 text-center text-slate border rounded-3 bg-surface">' +
        "No infrastructure reports match the selected filters." +
        "</div>";
      return;
    }

    const rows = issues
      .map((issue) => {
        const demoBadge = issue.is_demo_record
          ? '<span class="badge text-bg-light border ms-1">Demo Data</span>'
          : '<span class="badge text-bg-success-subtle text-success border ms-1">Live Record</span>';
        const color = markerColor(issue);
        return `
          <div class="list-group-item py-3 d-flex flex-wrap justify-content-between align-items-start gap-2">
            <div>
              <div class="d-flex align-items-center gap-2 mb-1">
                <span class="ig-legend-dot" style="background:${color};" aria-hidden="true"></span>
                <strong class="small">${escapeHtml(issue.reference_code)}</strong>
                ${demoBadge}
              </div>
              <div class="fw-semibold">${escapeHtml(issue.title)}</div>
              <div class="small text-slate">
                ${escapeHtml(issue.category)} &bull; ${escapeHtml(issue.ward_or_zone)}
                ${issue.reported_date ? " &bull; " + escapeHtml(issue.reported_date) : ""}
              </div>
            </div>
            <div class="text-end">
              <span class="ig-badge ig-badge-neutral">${escapeHtml(issue.status)}</span>
              <div class="mt-1">
                <a href="/track?ref=${encodeURIComponent(issue.reference_code)}" class="small fw-semibold text-decoration-none" style="color:var(--ig-emerald);">
                  Track &rarr;
                </a>
              </div>
            </div>
          </div>`;
      })
      .join("");

    listEl.innerHTML = `<div class="list-group">${rows}</div>`;
  }

  function renderMap(issues) {
    if (!map || !markerLayer) return;
    markerLayer.clearLayers();
    const bounds = [];

    issues.forEach((issue) => {
      const color = markerColor(issue);
      const circle = window.L.circleMarker([issue.latitude, issue.longitude], {
        radius: 9,
        fillColor: color,
        color: "#FFFFFF",
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.92,
      });

      const originLabel = issue.is_demo_record ? "Fictional Demo Record" : "Live Database Record";
      circle.bindPopup(
        `<div style="min-width:190px;">` +
          `<div style="font-size:11px;color:#64748B;font-weight:600;">${escapeHtml(issue.reference_code)} &bull; ${originLabel}</div>` +
          `<div style="font-weight:700;margin:2px 0;">${escapeHtml(issue.title)}</div>` +
          `<div style="font-size:12px;">${escapeHtml(issue.category)} &bull; <strong>${escapeHtml(issue.status)}</strong></div>` +
          `<div style="font-size:11px;color:#64748B;margin-top:3px;">Approx. Zone: ${escapeHtml(issue.ward_or_zone)}</div>` +
          `<div style="margin-top:6px;"><a href="/track?ref=${encodeURIComponent(issue.reference_code)}">View Status Timeline &rarr;</a></div>` +
        `</div>`
      );
      circle.addTo(markerLayer);
      bounds.push([issue.latitude, issue.longitude]);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    }
  }

  async function loadIssues() {
    const group = categorySelect ? categorySelect.value : "all";
    const status = statusSelect ? statusSelect.value : "all";
    setStatus("Loading infrastructure issues from database...", "text-slate");

    try {
      const url = `${endpoint}?group=${encodeURIComponent(group)}&status=${encodeURIComponent(status)}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const issues = Array.isArray(data.issues) ? data.issues : [];

      renderMap(issues);
      renderList(issues);

      if (!issues.length) {
        setStatus("No issues match the selected category and status filters.", "text-warning fw-medium");
      } else {
        setStatus(`Showing ${issues.length} privacy-safe issue record${issues.length === 1 ? "" : "s"}.`, "text-slate");
      }
    } catch (_err) {
      setStatus("Unable to load public issue data right now. Please try again shortly.", "text-danger fw-medium");
      if (listEl) {
        listEl.innerHTML =
          '<div class="alert alert-danger mb-0" role="alert">Failed to retrieve issue data from the server.</div>';
      }
    }
  }

  if (categorySelect) categorySelect.addEventListener("change", loadIssues);
  if (statusSelect) statusSelect.addEventListener("change", loadIssues);

  // Map vs Accessible List View Switcher
  if (modeMapBtn && modeListBtn && listEl) {
    modeMapBtn.addEventListener("click", () => {
      mapEl.hidden = false;
      listEl.hidden = true;
      modeMapBtn.classList.add("btn-emerald");
      modeMapBtn.classList.remove("btn-outline-forest");
      modeListBtn.classList.add("btn-outline-forest");
      modeListBtn.classList.remove("btn-emerald");
      modeMapBtn.setAttribute("aria-pressed", "true");
      modeListBtn.setAttribute("aria-pressed", "false");
      if (map) setTimeout(() => map.invalidateSize(), 80);
    });

    modeListBtn.addEventListener("click", () => {
      mapEl.hidden = true;
      listEl.hidden = false;
      modeListBtn.classList.add("btn-emerald");
      modeListBtn.classList.remove("btn-outline-forest");
      modeMapBtn.classList.add("btn-outline-forest");
      modeMapBtn.classList.remove("btn-emerald");
      modeListBtn.setAttribute("aria-pressed", "true");
      modeMapBtn.setAttribute("aria-pressed", "false");
    });
  }

  loadIssues();
})();
