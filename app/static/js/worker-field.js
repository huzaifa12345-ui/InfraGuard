/**
 * InfraGuard — Mobile-First Field Worker Controller
 * Handles Leaflet task map and resilient AJAX before/after evidence uploads with retry.
 */
document.addEventListener("DOMContentLoaded", () => {
  // 1. Task Location Map
  const mapEl = document.getElementById("ig-worker-map");
  if (mapEl && typeof window.L !== "undefined") {
    const lat = parseFloat(mapEl.getAttribute("data-lat") || "31.5204");
    const lon = parseFloat(mapEl.getAttribute("data-lon") || "74.3587");
    const label = mapEl.getAttribute("data-label") || "Assigned Site";
    const map = window.L.map("ig-worker-map", { scrollWheelZoom: false }).setView([lat, lon], 15);
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
    window.L.marker([lat, lon]).addTo(map).bindPopup(`<strong>${label}</strong>`).openPopup();
  }

  // 2. Resilient Before/After Evidence Upload with Progress & Retry
  const section = document.getElementById("evidence-section");
  if (!section) return;

  const uploadUrl = section.getAttribute("data-upload-url");
  const csrfToken = section.getAttribute("data-csrf");
  const progressWrap = document.getElementById("ig-ev-progress-wrap");
  const progressBar = document.getElementById("ig-ev-progress-bar");
  const progressPct = document.getElementById("ig-ev-progress-pct");
  const progressLabel = document.getElementById("ig-ev-progress-label");
  const retryWrap = document.getElementById("ig-ev-retry-wrap");
  const retryBtn = document.getElementById("ig-ev-retry-btn");

  let lastFailedUpload = null;

  function performUpload(file, evidenceType) {
    if (!file) return;
    const statusEl = document.getElementById(`ev-${evidenceType}-status`);
    if (file.size > 10 * 1024 * 1024) {
      if (statusEl) statusEl.innerHTML = '<span class="text-danger">File exceeds 10 MB limit.</span>';
      return;
    }

    if (retryWrap) retryWrap.hidden = true;
    if (progressWrap) progressWrap.hidden = false;
    if (progressLabel) progressLabel.textContent = `Uploading ${evidenceType}-repair photo...`;
    if (progressBar) progressBar.style.width = "10%";
    if (progressPct) progressPct.textContent = "10%";

    const fd = new FormData();
    fd.append("photo", file);
    fd.append("evidence_type", evidenceType);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", uploadUrl, true);
    xhr.setRequestHeader("X-CSRFToken", csrfToken);
    xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable && progressBar && progressPct) {
        const pct = Math.min(95, Math.round((e.loaded / e.total) * 95));
        progressBar.style.width = pct + "%";
        progressPct.textContent = pct + "%";
      }
    });

    xhr.onload = () => {
      if (progressWrap) progressWrap.hidden = true;
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch (_e) {}

      if (xhr.status >= 400 || !data.ok) {
        lastFailedUpload = { file, evidenceType };
        if (retryWrap) retryWrap.hidden = false;
        if (statusEl) statusEl.innerHTML = `<span class="text-danger">${data.error || "Upload failed. Tap Retry."}</span>`;
        return;
      }

      lastFailedUpload = null;
      if (statusEl) {
        statusEl.innerHTML =
          `<div class="text-success fw-semibold mb-1">Uploaded!</div>` +
          `<img src="${data.url}" alt="${evidenceType} preview" class="img-fluid rounded border" style="max-height:110px;">`;
      }
    };

    xhr.onerror = () => {
      if (progressWrap) progressWrap.hidden = true;
      lastFailedUpload = { file, evidenceType };
      if (retryWrap) retryWrap.hidden = false;
      if (statusEl) statusEl.innerHTML = '<span class="text-danger">Connection interrupted. Tap Retry Failed Upload.</span>';
    };

    xhr.send(fd);
  }

  document.querySelectorAll("[data-evidence-input]").forEach((input) => {
    input.addEventListener("change", () => {
      const evType = input.getAttribute("data-evidence-input");
      if (input.files && input.files[0]) {
        performUpload(input.files[0], evType);
      }
    });
  });

  if (retryBtn) {
    retryBtn.addEventListener("click", () => {
      if (lastFailedUpload) {
        performUpload(lastFailedUpload.file, lastFailedUpload.evidenceType);
      }
    });
  }
});
