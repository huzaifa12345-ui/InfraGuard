/**
 * InfraGuard — Interactive Miniature 3D City (Hero Scene)
 * Original Three.js architectural miniature featuring buildings, roads, footpaths,
 * trees, streetlights, moving vehicles, maintenance truck, drainage channels,
 * pothole, and clickable infrastructure markers.
 */
(function initLivingCityHero() {
  const container = document.getElementById("living-city-canvas");
  if (!container) return;

  const fallbackEl = document.getElementById("hero-webgl-fallback");
  const toggleBtn = document.getElementById("hero-3d-toggle");
  const panelEl = document.getElementById("hero-marker-panel");
  const panelTitle = document.getElementById("marker-panel-title");
  const panelBadge = document.getElementById("marker-panel-badge");
  const panelBody = document.getElementById("marker-panel-body");
  const panelClose = document.getElementById("marker-panel-close");

  if (typeof window.THREE === "undefined") {
    if (fallbackEl) fallbackEl.hidden = false;
    return;
  }

  const THREE = window.THREE;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.innerWidth < 768;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !isMobile, alpha: true, powerPreference: "high-performance" });
  } catch (_err) {
    if (fallbackEl) fallbackEl.hidden = false;
    return;
  }

  if (fallbackEl) fallbackEl.hidden = true;

  const scene = new THREE.Scene();
  const width = container.clientWidth || 580;
  const height = container.clientHeight || 460;

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 120);
  const baseCamPos = new THREE.Vector3(16.5, 13.5, 16.5);
  camera.position.copy(baseCamPos);
  camera.lookAt(0, 0.5, 0);

  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2));
  renderer.shadowMap.enabled = !isMobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  // Soft Civic Daylight Lighting
  const hemiLight = new THREE.HemisphereLight(0xf1f8f5, 0xcbd5e1, 1.1);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
  sunLight.position.set(14, 24, 12);
  if (!isMobile) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 55;
    sunLight.shadow.camera.left = -16;
    sunLight.shadow.camera.right = 16;
    sunLight.shadow.camera.top = 16;
    sunLight.shadow.camera.bottom = -16;
  }
  scene.add(sunLight);

  const city = new THREE.Group();
  scene.add(city);

  // Base Island Platform
  const groundBase = new THREE.Mesh(
    new THREE.BoxGeometry(21, 0.9, 21),
    new THREE.MeshStandardMaterial({ color: 0x0f2d28, roughness: 0.9 })
  );
  groundBase.position.y = -0.45;
  groundBase.receiveShadow = true;
  city.add(groundBase);

  const lawnSurface = new THREE.Mesh(
    new THREE.BoxGeometry(20.4, 0.12, 20.4),
    new THREE.MeshStandardMaterial({ color: 0xd1ebd9, roughness: 0.92 })
  );
  lawnSurface.position.y = 0.06;
  lawnSurface.receiveShadow = true;
  city.add(lawnSurface);

  // Intersecting Roads & Footpaths
  const footpathMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  const fpNS = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 20.4), footpathMat);
  const fpEW = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.16, 4.4), footpathMat);
  fpNS.position.y = 0.1;
  fpEW.position.y = 0.1;
  fpNS.receiveShadow = true;
  fpEW.receiveShadow = true;
  city.add(fpNS, fpEW);

  const roadNS = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.19, 20.45), asphaltMat);
  const roadEW = new THREE.Mesh(new THREE.BoxGeometry(20.45, 0.19, 3.2), asphaltMat);
  roadNS.position.y = 0.11;
  roadEW.position.y = 0.11;
  roadNS.receiveShadow = true;
  roadEW.receiveShadow = true;
  city.add(roadNS, roadEW);

  // Road Lane Dashes
  for (let i = -8; i <= 8; i += 2) {
    if (Math.abs(i) < 2.2) continue;
    const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.95), dashMat);
    d1.position.set(0, 0.215, i);
    const d2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.12), dashMat);
    d2.position.set(i, 0.215, 0);
    city.add(d1, d2);
  }

  // Drainage Channel & Roadside Grates (blue-tinted water channel on east side)
  const drainChannel = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.14, 19.6),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.15 })
  );
  drainChannel.position.set(1.82, 0.14, 0);
  city.add(drainChannel);

  const grateMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.4 });
  [-6.5, -3.2, 3.2, 6.5].forEach((zPos) => {
    const grate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.7), grateMat);
    grate.position.set(1.75, 0.22, zPos);
    city.add(grate);
  });

  // Visible Road Pothole (Westbound lane)
  const pothole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.35, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 1 })
  );
  pothole.position.set(-4.8, 0.2, 0.65);
  city.add(pothole);

  // Residential & Commercial Low-Poly Buildings
  const bldgSpecs = [
    { x: -6.2, z: -6.2, w: 3.1, h: 3.6, d: 2.8, c: 0xffffff, roof: 0x087f5b },
    { x: -3.5, z: -6.8, w: 2.0, h: 4.8, d: 2.2, c: 0xf1f5f9, roof: 0x102c29 },
    { x: -6.8, z: -3.5, w: 2.3, h: 2.4, d: 2.2, c: 0xfef3c7, roof: 0xd97706 },
    { x: 5.8, z: -6.2, w: 2.8, h: 5.4, d: 2.8, c: 0xffffff, roof: 0x2563eb },
    { x: 6.2, z: -3.4, w: 2.2, h: 3.1, d: 2.0, c: 0xe2e8f0, roof: 0x087f5b },
    { x: -6.2, z: 5.8, w: 3.0, h: 2.8, d: 2.6, c: 0xffffff, roof: 0x102c29 },
    { x: -3.6, z: 6.6, w: 2.1, h: 4.1, d: 2.1, c: 0xf1f8f5, roof: 0x087f5b },
    { x: 6.0, z: 6.0, w: 3.2, h: 3.8, d: 2.9, c: 0xffffff, roof: 0x0f766e },
    { x: 3.5, z: 6.8, w: 1.9, h: 2.6, d: 1.9, c: 0xf8fafc, roof: 0x334155 },
  ];

  const windowMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.25, metalness: 0.2 });

  bldgSpecs.forEach((b) => {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(b.w, b.h, b.d),
      new THREE.MeshStandardMaterial({ color: b.c, roughness: 0.72 })
    );
    body.position.set(b.x, b.h / 2 + 0.12, b.z);
    body.castShadow = !isMobile;
    body.receiveShadow = true;
    city.add(body);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 0.16, 0.24, b.d + 0.16),
      new THREE.MeshStandardMaterial({ color: b.roof, roughness: 0.6 })
    );
    roof.position.set(b.x, b.h + 0.24, b.z);
    roof.castShadow = !isMobile;
    city.add(roof);

    // Subtle facade window band
    const band = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.04, 0.35, b.d + 0.04), windowMat);
    band.position.set(b.x, b.h * 0.62 + 0.12, b.z);
    city.add(band);
  });

  // Stylized Trees & Landscaped Park Corner
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x087f5b, roughness: 0.8 });
  const foliageLightMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.8 });

  [
    [-3.4, -3.4], [-8.5, -8.3], [-8.4, 3.4], [3.5, -3.5], [8.5, -8.1],
    [8.2, 3.3], [3.3, 3.6], [8.6, 8.4], [-8.4, 8.2],
  ].forEach(([tx, tz], idx) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.7, 6), trunkMat);
    trunk.position.set(tx, 0.46, tz);
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 1.45, 7),
      idx % 2 === 0 ? foliageMat : foliageLightMat
    );
    crown.position.set(tx, 1.35, tz);
    crown.castShadow = !isMobile;
    city.add(trunk, crown);
  });

  // Streetlights
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.5 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  [
    [-2.05, -5.2], [2.05, -5.2], [-2.05, 5.2], [2.05, 5.2],
    [-5.5, -2.05], [5.5, 2.05],
  ].forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 6), poleMat);
    pole.position.set(lx, 1.1, lz);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), lampMat);
    lamp.position.set(lx, 2.05, lz);
    city.add(pole, lamp);
  });

  // Moving Vehicles & Maintenance Truck
  function createVehicle(bodyColor, isTruck) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(isTruck ? 0.78 : 0.62, isTruck ? 0.42 : 0.3, isTruck ? 1.45 : 1.1),
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45 })
    );
    body.position.y = 0.25;
    body.castShadow = !isMobile;
    g.add(body);

    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(isTruck ? 0.72 : 0.54, 0.28, isTruck ? 0.55 : 0.55),
      new THREE.MeshStandardMaterial({ color: isTruck ? 0xf59e0b : 0xf8fafc, roughness: 0.35 })
    );
    cab.position.set(0, 0.52, isTruck ? 0.32 : -0.05);
    g.add(cab);
    return g;
  }

  const car1 = createVehicle(0x2563eb, false);
  const car2 = createVehicle(0x475569, false);
  const maintTruck = createVehicle(0x087f5b, true);
  city.add(car1, car2, maintTruck);

  // Interactive Floating Infrastructure Markers
  const markerData = [
    {
      id: "reported-road",
      x: -4.8,
      z: 0.65,
      color: 0xdc2626,
      badge: "Reported Issue",
      badgeClass: "ig-badge-rejected",
      title: "Road Pothole — West Avenue",
      body: "Citizen-submitted photo verified for relevance. Queued for administrative priority review.",
    },
    {
      id: "in-progress",
      x: -0.75,
      z: -4.8,
      color: 0xf59e0b,
      badge: "Maintenance In Progress",
      badgeClass: "ig-badge-pending",
      title: "Surface Resurfacing — North Corridor",
      body: "Assigned maintenance crew on site. Progress updates and repair evidence are tracked in real time.",
    },
    {
      id: "resolved",
      x: 5.4,
      z: -0.75,
      color: 0x087f5b,
      badge: "Verified Resolved",
      badgeClass: "ig-badge-resolved",
      title: "Repaired Curb & Asphalt — East Square",
      body: "Completion evidence uploaded by crew and approved by an administrator.",
    },
    {
      id: "drainage",
      x: 1.75,
      z: 3.2,
      color: 0x2563eb,
      badge: "Drainage Category",
      badgeClass: "ig-badge-progress",
      title: "Blocked Storm Drain — Canal Sidewalk",
      body: "Drainage grate obstruction flagged for inspection and sediment clearing.",
    },
  ];

  const interactiveMeshes = [];
  const markerGroups = markerData.map((m) => {
    const group = new THREE.Group();
    group.position.set(m.x, 1.55, m.z);

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 1),
      new THREE.MeshStandardMaterial({
        color: m.color,
        emissive: m.color,
        emissiveIntensity: 0.28,
        roughness: 0.25,
      })
    );
    orb.userData = { marker: m };
    interactiveMeshes.push(orb);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 20),
      new THREE.MeshBasicMaterial({ color: m.color, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -1.32;

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6),
      new THREE.MeshBasicMaterial({ color: m.color, transparent: true, opacity: 0.55 })
    );
    stem.position.y = -0.68;

    group.add(orb, ring, stem);
    city.add(group);
    return { group, orb, ring, data: m, baseY: 1.55 };
  });

  function openMarkerPanel(marker) {
    if (!panelEl) return;
    panelTitle.textContent = marker.title;
    panelBadge.textContent = marker.badge;
    panelBadge.className = "ig-badge " + marker.badgeClass;
    panelBody.textContent = marker.body;
    panelEl.hidden = false;
    if (panelClose) panelClose.focus();
  }

  if (panelClose && panelEl) {
    panelClose.addEventListener("click", () => {
      panelEl.hidden = true;
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && panelEl && !panelEl.hidden) {
      panelEl.hidden = true;
    }
  });

  // Pointer parallax & Raycaster for Hover + Click
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(-99, -99);
  let targetTiltX = 0;
  let targetTiltY = 0;
  let hoveredOrb = null;

  function updatePointer(evt) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
    targetTiltY = pointer.x * 0.24;
    targetTiltX = pointer.y * 0.08;
  }

  renderer.domElement.addEventListener("pointermove", (evt) => {
    updatePointer(evt);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactiveMeshes, false);
    if (hits.length > 0) {
      hoveredOrb = hits[0].object;
      renderer.domElement.style.cursor = "pointer";
    } else {
      hoveredOrb = null;
      renderer.domElement.style.cursor = "default";
    }
  });

  renderer.domElement.addEventListener("click", (evt) => {
    updatePointer(evt);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactiveMeshes, false);
    if (hits.length > 0 && hits[0].object.userData.marker) {
      openMarkerPanel(hits[0].object.userData.marker);
    }
  });

  // Pause / Resume & Viewport Visibility
  let isPaused = prefersReducedMotion;
  let isInViewport = true;
  let rafId = null;

  function syncToggleLabel() {
    if (!toggleBtn) return;
    toggleBtn.setAttribute("aria-pressed", String(isPaused));
    toggleBtn.innerHTML = isPaused
      ? '<i data-lucide="play" style="width:14px;height:14px;"></i><span>Resume 3D</span>'
      : '<i data-lucide="pause" style="width:14px;height:14px;"></i><span>Pause 3D</span>';
    if (window.lucide) window.lucide.createIcons();
  }

  if (toggleBtn) {
    syncToggleLabel();
    toggleBtn.addEventListener("click", () => {
      isPaused = !isPaused;
      syncToggleLabel();
    });
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        isInViewport = entries[0].isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(container);
  }

  window.addEventListener("resize", () => {
    const w = container.clientWidth || 580;
    const h = container.clientHeight || 460;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  const clock = new THREE.Clock();
  let simTime = 0;

  function animate() {
    rafId = requestAnimationFrame(animate);
    if (!isInViewport) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    if (!isPaused) {
      simTime += dt;
    }

    // Gentle cursor-responsive rotation
    city.rotation.y += (targetTiltY - city.rotation.y) * 0.05;
    city.rotation.x += (targetTiltX - city.rotation.x) * 0.05;

    // Vehicles moving smoothly along road corridors
    const zLoop1 = ((simTime * 2.1 + 10) % 18) - 9;
    car1.position.set(0.75, 0.21, zLoop1);
    car1.rotation.y = 0;

    const xLoop2 = ((simTime * 1.65 + 4) % 18) - 9;
    car2.position.set(-xLoop2, 0.21, -0.75);
    car2.rotation.y = -Math.PI / 2;

    const zTruck = ((simTime * 1.15) % 18) - 9;
    maintTruck.position.set(-0.75, 0.21, -zTruck);
    maintTruck.rotation.y = Math.PI;

    // Floating markers & hover scaling
    markerGroups.forEach((m, idx) => {
      const bob = Math.sin(simTime * 2.2 + idx * 1.5) * 0.14;
      m.group.position.y = m.baseY + bob;
      const targetScale = hoveredOrb === m.orb ? 1.28 : 1.0;
      m.orb.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.12);
      const pulse = 1 + (Math.sin(simTime * 2.2 + idx * 1.5) + 1) * 0.18;
      m.ring.scale.set(pulse, pulse, 1);
    });

    renderer.render(scene, camera);
  }

  animate();

  // Resource Disposal on Unload
  window.addEventListener("beforeunload", () => {
    if (rafId) cancelAnimationFrame(rafId);
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((mat) => mat.dispose());
        else obj.material.dispose();
      }
    });
    renderer.dispose();
  });
})();
