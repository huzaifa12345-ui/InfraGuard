/**
 * InfraGuard — Lazy-Loaded 3D Underground Drainage Cutaway Visualization
 * Shows road surface, nearby damaged patch, soil strata, drainage pipes,
 * inspection chambers, animated flowing water, and a blocked section.
 */
(function initUndergroundDrainage() {
  const container = document.getElementById("drainage-cutaway-canvas");
  if (!container) return;

  const toggleViewBtn = document.getElementById("drainage-view-toggle");
  const modeLabel = document.getElementById("drainage-mode-label");
  const fallbackEl = document.getElementById("drainage-fallback");

  let initialized = false;
  let showUnderground = true;

  function syncCutawayMode() {
    if (modeLabel) {
      modeLabel.textContent = showUnderground
        ? "Underground Cutaway Active — Pipes & Blockage Visible"
        : "Surface View Active — Road & Manhole Cover";
    }
    if (toggleViewBtn) {
      toggleViewBtn.setAttribute("aria-pressed", String(showUnderground));
      toggleViewBtn.textContent = showUnderground ? "Switch to Surface View" : "Reveal Underground View";
    }
  }

  if (toggleViewBtn) {
    syncCutawayMode();
    toggleViewBtn.addEventListener("click", () => {
      showUnderground = !showUnderground;
      syncCutawayMode();
    });
  }

  function bootScene() {
    if (initialized) return;
    initialized = true;

    if (typeof window.THREE === "undefined") {
      if (fallbackEl) fallbackEl.hidden = false;
      return;
    }

    const THREE = window.THREE;
    const isMobile = window.innerWidth < 768;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isMobile, alpha: true });
    } catch (_e) {
      if (fallbackEl) fallbackEl.hidden = false;
      return;
    }

    if (fallbackEl) fallbackEl.hidden = true;

    const scene = new THREE.Scene();
    const w = container.clientWidth || 540;
    const h = container.clientHeight || 380;
    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 80);
    camera.position.set(8.5, 4.2, 10.5);
    camera.lookAt(0, -0.4, 0);

    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.1));
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(8, 12, 10);
    scene.add(dir);

    const root = new THREE.Group();
    scene.add(root);

    // Surface Road Group (slides/fades upward when Underground view is active)
    const surfaceGroup = new THREE.Group();
    const roadSlab = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.45, 4.6),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
    );
    roadSlab.position.y = 1.35;
    surfaceGroup.add(roadSlab);

    // Highlighted nearby damaged road patch
    const damagedPatch = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.08, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.9 })
    );
    damagedPatch.position.set(1.6, 1.59, -0.4);
    surfaceGroup.add(damagedPatch);

    // Manhole cover on surface
    const manholeLid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.4 })
    );
    manholeLid.position.set(-2.6, 1.59, 0.2);
    surfaceGroup.add(manholeLid);
    root.add(surfaceGroup);

    // Soil Strata Cutaway (Sub-base + Deep Clay Layer)
    const subBase = new THREE.Mesh(
      new THREE.BoxGeometry(10.3, 1.1, 4.4),
      new THREE.MeshStandardMaterial({ color: 0xb4956b, roughness: 0.95, transparent: true, opacity: 0.55 })
    );
    subBase.position.y = 0.52;
    root.add(subBase);

    const deepSoil = new THREE.Mesh(
      new THREE.BoxGeometry(10.3, 1.8, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x6b5344, roughness: 0.95, transparent: true, opacity: 0.65 })
    );
    deepSoil.position.y = -0.95;
    root.add(deepSoil);

    // Underground Drainage Pipe & Inspection Chambers
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.25 });
    const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 9.6, 18), pipeMat);
    mainPipe.rotation.z = Math.PI / 2;
    mainPipe.position.set(0, -0.65, 0.2);
    root.add(mainPipe);

    [-2.6, 2.8].forEach((cx) => {
      const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.3, 14), pipeMat);
      chamber.position.set(cx, 0.15, 0.2);
      root.add(chamber);
    });

    // Blocked Drainage Section (amber/debris highlight inside pipe)
    const blockage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.58, 0),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.85, emissive: 0xd97706, emissiveIntensity: 0.25 })
    );
    blockage.position.set(1.5, -0.65, 0.25);
    root.add(blockage);

    // Animated Flowing Water Droplets
    const waterMat = new THREE.MeshBasicMaterial({ color: 0x2563eb });
    const droplets = [];
    for (let i = 0; i < 12; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), waterMat);
      drop.position.set(-4.5 + i * 0.52, -0.65, 0.82);
      root.add(drop);
      droplets.push(drop);
    }

    let isInViewport = true;

    const visObserver = new IntersectionObserver(
      (entries) => {
        isInViewport = entries[0].isIntersecting;
      },
      { threshold: 0.05 }
    );
    visObserver.observe(container);

    window.addEventListener("resize", () => {
      const nw = container.clientWidth || 540;
      const nh = container.clientHeight || 380;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      if (!isInViewport) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const targetSurfaceY = showUnderground ? 1.15 : 0.0;
      surfaceGroup.position.y += (targetSurfaceY - surfaceGroup.position.y) * 0.08;

      const targetSoilOpacity = showUnderground ? 0.35 : 0.92;
      subBase.material.opacity += (targetSoilOpacity - subBase.material.opacity) * 0.08;
      deepSoil.material.opacity += (targetSoilOpacity + 0.1 - deepSoil.material.opacity) * 0.08;

      if (!prefersReducedMotion) {
        droplets.forEach((d) => {
          d.position.x += dt * 1.4;
          if (d.position.x > 1.0) {
            d.position.x = -4.6;
          }
        });
      }

      renderer.render(scene, camera);
    }
    animate();

    window.addEventListener("beforeunload", () => {
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
    });
  }

  // Lazy-load when section approaches viewport
  if ("IntersectionObserver" in window) {
    const lazyObs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          bootScene();
          lazyObs.disconnect();
        }
      },
      { rootMargin: "200px 0px" }
    );
    lazyObs.observe(container);
  } else {
    bootScene();
  }
})();
