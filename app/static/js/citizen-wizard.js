/**
 * InfraGuard — Citizen Photo-First Reporting Wizard Controller
 * Handles Step 1 AJAX upload & verification, Step 2 category sync,
 * Step 3 GPS + Leaflet draggable marker, and Confirmation copy button.
 */
document.addEventListener("DOMContentLoaded", () => {
  // ======================================================================
  // STEP 1: Photo-First Drag & Drop, Camera Upload, Verification Progress
  // ======================================================================
  const dropzone = document.getElementById("ig-dropzone");
  if (dropzone) {
    const uploadUrl = dropzone.getAttribute("data-upload-url");
    const csrfToken = dropzone.getAttribute("data-csrf");
    const fileInput = document.getElementById("ig-file-input");
    const cameraInput = document.getElementById("ig-camera-input");
    const progressWrap = document.getElementById("ig-upload-progress-wrap");
    const progressBar = document.getElementById("ig-upload-bar");
    const progressPct = document.getElementById("ig-upload-percent");
    const statusText = document.getElementById("ig-upload-status-text");
    const feedbackEl = document.getElementById("ig-verify-feedback");
    const previewCard = document.getElementById("ig-preview-card");
    const previewImg = document.getElementById("ig-preview-img");
    const replaceBtn = document.getElementById("ig-replace-photo");
    const removeBtn = document.getElementById("ig-remove-photo");
    const manualBox = document.getElementById("ig-manual-review-box");
    const manualCheckbox = document.getElementById("manual_review_opt_in");
    const nextBtn = document.getElementById("ig-step1-next");

    function setFeedback(html) {
      if (feedbackEl) feedbackEl.innerHTML = html;
    }

    function syncNextButton(canProceed, allowManual) {
      if (!nextBtn) return;
      if (canProceed) {
        nextBtn.disabled = false;
      } else if (allowManual && manualCheckbox) {
        nextBtn.disabled = !manualCheckbox.checked;
      } else {
        nextBtn.disabled = true;
      }
    }

    if (manualCheckbox) {
      manualCheckbox.addEventListener("change", () => {
        if (!manualBox.hidden) {
          nextBtn.disabled = !manualCheckbox.checked;
        }
      });
    }

    function uploadFile(file) {
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        setFeedback('<div class="alert alert-danger small mb-0">File exceeds the 10 MB maximum size limit.</div>');
        return;
      }

      if (progressWrap) progressWrap.hidden = false;
      if (progressBar) progressBar.style.width = "15%";
      if (progressPct) progressPct.textContent = "15%";
      if (statusText) statusText.textContent = "Uploading photograph...";
      if (nextBtn) nextBtn.disabled = true;

      const formData = new FormData();
      formData.append("photo", file);
      formData.append("is_primary", "true");

      const xhr = new XMLHttpRequest();
      xhr.open("POST", uploadUrl, true);
      xhr.setRequestHeader("X-CSRFToken", csrfToken);

      xhr.upload.addEventListener("progress", (e) => {
        if (e.lengthComputable && progressBar && progressPct) {
          const pct = Math.min(85, Math.round((e.loaded / e.total) * 85));
          progressBar.style.width = pct + "%";
          progressPct.textContent = pct + "%";
          if (pct >= 80 && statusText) {
            statusText.textContent = "Running server-side image relevance verification...";
          }
        }
      });

      xhr.onload = () => {
        if (progressBar) progressBar.style.width = "100%";
        if (progressPct) progressPct.textContent = "100%";
        setTimeout(() => { if (progressWrap) progressWrap.hidden = true; }, 400);

        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch (_e) {}

        if (xhr.status >= 400 || !data.ok) {
          setFeedback(`<div class="alert alert-danger small mb-0">${data.error || "Upload failed. Please try a JPG, PNG, or WebP image."}</div>`);
          syncNextButton(false, false);
          return;
        }

        if (previewImg) previewImg.src = data.photo_url;
        if (previewCard) previewCard.hidden = false;
        if (removeBtn) removeBtn.setAttribute("data-photo-id", String(data.photo_id));

        if (data.decision === "relevant") {
          if (manualBox) manualBox.hidden = true;
          const sug = data.predicted_category ? ` (Suggested: ${data.predicted_category})` : "";
          setFeedback(`<div class="alert alert-success small mb-0"><strong>Photo Verified:</strong> ${data.message}${sug}</div>`);
          syncNextButton(true, false);
        } else if (data.decision === "uncertain") {
          if (manualBox) manualBox.hidden = false;
          if (manualCheckbox) manualCheckbox.checked = false;
          setFeedback(`<div class="alert alert-warning small mb-0"><strong>Uncertain Image:</strong> ${data.message}</div>`);
          syncNextButton(false, true);
        } else {
          if (manualBox) manualBox.hidden = true;
          setFeedback(`<div class="alert alert-danger small mb-0">${data.message}</div>`);
          syncNextButton(false, false);
        }
      };

      xhr.onerror = () => {
        if (progressWrap) progressWrap.hidden = true;
        setFeedback('<div class="alert alert-danger small mb-0">Network error while uploading photograph. Please try again.</div>');
      };

      xhr.send(formData);
    }

    if (fileInput) fileInput.addEventListener("change", () => uploadFile(fileInput.files[0]));
    if (cameraInput) cameraInput.addEventListener("change", () => uploadFile(cameraInput.files[0]));
    if (replaceBtn && fileInput) replaceBtn.addEventListener("click", () => fileInput.click());

    if (removeBtn) {
      removeBtn.addEventListener("click", async () => {
        const pid = removeBtn.getAttribute("data-photo-id");
        if (pid) {
          await fetch(`/citizen/report/api/remove-photo/${pid}`, {
            method: "POST",
            headers: { "X-CSRFToken": csrfToken },
          }).catch(() => {});
        }
        if (previewCard) previewCard.hidden = true;
        if (previewImg) previewImg.src = "";
        if (manualBox) manualBox.hidden = true;
        setFeedback('<div class="alert alert-light border small mb-0">Photograph removed. Please upload a road or drainage photo to continue.</div>');
        syncNextButton(false, false);
      });
    }

    ["dragenter", "dragover"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add("border-success", "bg-mint");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove("border-success", "bg-mint");
      });
    });
    dropzone.addEventListener("drop", (e) => {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) uploadFile(f);
    });
  }

  // ======================================================================
  // STEP 2: Road / Drainage Category -> Issue Type Sync + TF-IDF Suggestion
  // ======================================================================
  const issueSelect = document.getElementById("issue_type");
  if (issueSelect) {
    const roadTypes = JSON.parse(issueSelect.getAttribute("data-road-types") || "[]");
    const drainageTypes = JSON.parse(issueSelect.getAttribute("data-drainage-types") || "[]");

    function setGroupOptions(group) {
      const list = group === "Drainage" ? drainageTypes : roadTypes;
      issueSelect.innerHTML = list
        .map((item) => `<option value="${item}">${item}</option>`)
        .join("");
    }

    document.querySelectorAll('input[name="service_group"]').forEach((radio) => {
      radio.addEventListener("change", () => setGroupOptions(radio.value));
    });

    const suggestBtn = document.getElementById("ig-suggest-category-btn");
    const descInput = document.getElementById("description");
    const statusEl = document.getElementById("ig-text-suggest-status");

    if (suggestBtn && descInput) {
      suggestBtn.addEventListener("click", async () => {
        const text = descInput.value.trim();
        if (text.length < 8) {
          if (statusEl) statusEl.textContent = "Please type at least 8 characters before requesting a category suggestion.";
          return;
        }
        suggestBtn.disabled = true;
        if (statusEl) statusEl.textContent = "Analyzing description with TF-IDF + Logistic Regression...";
        try {
          const resp = await fetch(suggestBtn.getAttribute("data-suggest-url"), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-CSRFToken": suggestBtn.getAttribute("data-csrf"),
            },
            body: JSON.stringify({ description: text }),
          });
          const data = await resp.json();
          if (!resp.ok || !data.ok) {
            if (statusEl) statusEl.textContent = data.error || "Could not generate a suggestion.";
          } else if (data.suggested_group === "Road" || data.suggested_group === "Drainage") {
            const targetRadio = document.querySelector(`input[name="service_group"][value="${data.suggested_group}"]`);
            if (targetRadio) {
              targetRadio.checked = true;
              setGroupOptions(data.suggested_group);
            }
            if (statusEl) {
              statusEl.textContent = `Suggested category: ${data.suggested_group} (${Math.round(data.confidence * 100)}% confidence). You can change this anytime.`;
            }
          } else if (statusEl) {
            statusEl.textContent = `Model returned '${data.suggested_group}'. Please select Road or Drainage manually.`;
          }
        } catch (_e) {
          if (statusEl) statusEl.textContent = "Category suggestion service temporarily unavailable.";
        } finally {
          suggestBtn.disabled = false;
        }
      });
    }
  }

  // ======================================================================
  // STEP 3: Browser Geolocation + Interactive Draggable Leaflet Marker
  // ======================================================================
  const wizMapEl = document.getElementById("ig-wizard-map");
  if (wizMapEl) {
    const latInput = document.getElementById("latitude");
    const lonInput = document.getElementById("longitude");
    const geoStatus = document.getElementById("ig-geo-status");
    const gpsBtn = document.getElementById("ig-btn-gps");
    const manualBtn = document.getElementById("ig-btn-manual");

    const initLat = parseFloat(latInput ? latInput.value : "31.5204") || 31.5204;
    const initLon = parseFloat(lonInput ? lonInput.value : "74.3587") || 74.3587;

    let map = null;
    let marker = null;

    function updateCoords(lat, lon) {
      if (latInput) latInput.value = Number(lat).toFixed(6);
      if (lonInput) lonInput.value = Number(lon).toFixed(6);
    }

    if (typeof window.L !== "undefined") {
      map = window.L.map("ig-wizard-map").setView([initLat, initLon], 14);
      const tiles = window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      });
      tiles.on("tileerror", () => {
        if (geoStatus) {
          geoStatus.textContent =
            "Map tiles are temporarily unavailable. You can still type your street address and coordinates below.";
        }
      });
      tiles.addTo(map);

      marker = window.L.marker([initLat, initLon], { draggable: true }).addTo(map);
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        updateCoords(pos.lat, pos.lng);
      });
      map.on("click", (e) => {
        marker.setLatLng(e.latlng);
        updateCoords(e.latlng.lat, e.latlng.lng);
      });
    } else if (geoStatus) {
      geoStatus.textContent = "Interactive map failed to load. Please enter your address and coordinates manually below.";
    }

    if (gpsBtn) {
      gpsBtn.addEventListener("click", () => {
        if (!navigator.geolocation) {
          if (geoStatus) geoStatus.textContent = "GPS geolocation is not supported by this browser. Please select your location manually.";
          return;
        }
        if (geoStatus) geoStatus.textContent = "Detecting your current GPS location...";
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const { latitude, longitude } = pos.coords;
            updateCoords(latitude, longitude);
            if (map && marker) {
              map.setView([latitude, longitude], 16);
              marker.setLatLng([latitude, longitude]);
            }
            if (geoStatus) geoStatus.textContent = "Current location detected. Drag the pin if you need to fine-tune the spot.";
          },
          (err) => {
            const messages = {
              1: "Location permission was denied. Please select your location manually on the map or enter the address below.",
              2: "GPS position is currently unavailable. Please place the pin manually on the map.",
              3: "GPS request timed out. Please try again or select the location manually.",
            };
            if (geoStatus) geoStatus.textContent = messages[err.code] || "Could not detect GPS location. Use manual selection below.";
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
      });
    }

    if (manualBtn) {
      manualBtn.addEventListener("click", () => {
        if (geoStatus) geoStatus.textContent = "Click anywhere on the map or drag the marker, then enter the street address or landmark below.";
        const addr = document.getElementById("address_text");
        if (addr) addr.focus();
      });
    }
  }

  // ======================================================================
  // CONFIRMATION: Copy Reference Button
  // ======================================================================
  const copyBtn = document.getElementById("ig-copy-ref");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const val = copyBtn.getAttribute("data-copy-value") || "";
      try {
        await navigator.clipboard.writeText(val);
        copyBtn.textContent = "Copied!";
        setTimeout(() => { copyBtn.textContent = "Copy Reference"; }, 2000);
      } catch (_err) {
        copyBtn.textContent = val;
      }
    });
  }
});
