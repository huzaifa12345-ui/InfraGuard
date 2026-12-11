/**
 * InfraGuard — Lazy-Loaded 4-Stage Road Repair Lifecycle 3D Scene
 * Synchronized with GSAP timelines and accessible Prev / Next / Play-Pause controls.
 * Stages: 0=Report, 1=Review, 2=Repair, 3=Resolve
 */
(function initLifecycleRepair3D() {
  const container = document.getElementById("lifecycle-3d-canvas");
  if (!container) return;

  const prevBtn = document.getElementById("lifecycle-prev");
  const nextBtn = document.getElementById("lifecycle-next");
  const playBtn = document.getElementById("lifecycle-play");
  const stageButtons = Array.from(document.querySelectorAll("[data-lifecycle-stage]"));
  const stageTitleEl = document.getElementById("lifecycle-stage-title");
  const stageDescEl = document.getElementById("lifecycle-stage-desc");

  const STAGES = [
    {
      title: "1. Report — Photo-First Submission",
      desc: "A citizen photographs the road pothole, confirms location on the map, and submits the issue with automated image relevance checks.",
    },
    {
      title: "2. Review — Administrative Verification",
      desc: "An administrator validates the report, checks for nearby duplicates, sets repair priority, and dispatches an available maintenance crew.",
    },
    {
      title: "3. Repair — Field Crew On Site",
      desc: "The assigned maintenance truck arrives, safety cones secure the work zone, workers resurface the damaged asphalt, and upload repair evidence.",
    },
    {
      title: "4. Resolve — Verified Completion",
      desc: "An administrator inspects the uploaded completion evidence and approves the repair. Only then does the complaint transition to Resolved.",
    },
  ];

  let currentStage = 0;
  let isPlaying = false;
  let autoTimer = null;
  let sceneHooks = null;

  function applyStage(idx) {
    currentStage = (idx + STAGES.length) % STAGES.length;
    const info = STAGES[currentStage];
    if (stageTitleEl) stageTitleEl.textContent = info.title;
    if (stageDescEl) stageDescEl.textContent = info.desc;

    stageButtons.forEach((btn, i) => {
      btn.classList.toggle("is-active", i === currentStage);
      btn.setAttribute("aria-current", i === currentStage ? "step" : "false");
    });

    if (sceneHooks) {
      sceneHooks.goToStage(currentStage);
    }
  }

  function setPlaying(play) {
    isPlaying = play;
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    if (isPlaying) {
      autoTimer = setInterval(() => applyStage(currentStage + 1), 3600);
    }
    if (playBtn) {
      playBtn.setAttribute("aria-pressed", String(isPlaying));
      playBtn.textContent = isPlaying ? "Pause" : "Play";
    }
  }

  if (prevBtn) prevBtn.addEventListener("click", () => { setPlaying(false); applyStage(currentStage - 1); });
  if (nextBtn) nextBtn.addEventListener("click", () => { setPlaying(false); applyStage(currentStage + 1); });
  if (playBtn) playBtn.addEventListener("click", () => setPlaying(!isPlaying));
  stageButtons.forEach((btn, idx) => {
    btn.addEventListener("click", () => { setPlaying(false); applyStage(idx); });
  });

  applyStage(0);

  let initialized = false;
  function bootScene() {
    if (initialized || typeof window.THREE === "undefined") return;
    initialized = true;

    const THREE = window.THREE;
    const isMobile = window.innerWidth < 768;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isMobile, alpha: true });
    } catch (_e) {
      return;
    }

    const scene = new THREE.Scene();
    const w = container.clientWidth || 560;
    const h = container.clientHeight || 360;
    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 80);
    camera.position.set(7.5, 6.2, 9.2);
    camera.lookAt(0, 0.4, 0);

    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.15));
    const dir = new THREE.DirectionalLight(0xffffff, 1.1);
    dir.position.set(8, 15, 8);
    scene.add(dir);

    // Road Base
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.4, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 })
    );
    scene.add(road);

    const sidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.48, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 })
    );
    sidewalk.position.set(0, 0.04, -2.7);
    scene.add(sidewalk);

    // Damaged Pothole vs Repaired Asphalt Patch
    const pothole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.72, 0.12, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 1 })
    );
    pothole.position.set(0, 0.19, 0.3);
    scene.add(pothole);

    const freshAsphalt = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.14, 1.9),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 })
    );
    freshAsphalt.position.set(0, 0.16, 0.3);
    freshAsphalt.scale.set(0.01, 1, 0.01);
    scene.add(freshAsphalt);

    // Red Issue Marker & Submission Signal Ring
    const redMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 1),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xdc2626, emissiveIntensity: 0.3 })
    );
    redMarker.position.set(0, 1.6, 0.3);
    scene.add(redMarker);

    const signalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.92, 24),
      new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide, transparent: true, opacity: 0 })
    );
    signalRing.rotation.x = -Math.PI / 2;
    signalRing.position.set(0, 0.25, 0.3);
    scene.add(signalRing);

    // Maintenance Truck + Crew + Cones
    const truck = new THREE.Group();
    const truckBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.85, 1.25),
      new THREE.MeshStandardMaterial({ color: 0x087f5b, roughness: 0.45 })
    );
    truckBody.position.y = 0.65;
    const truckCab = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.65, 1.15),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 })
    );
    truckCab.position.set(0.9, 1.15, 0);
    truck.add(truckBody, truckCab);
    truck.position.set(-8.5, 0.05, -0.8);
    scene.add(truck);

    const crewGroup = new THREE.Group();
    [-1.4, 1.4].forEach((cx) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 0.55, 8),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b })
      );
      cone.position.set(cx, 0.48, 1.35);
      crewGroup.add(cone);
    });
    const worker = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.22, 0.55, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b })
    );
    worker.position.set(-0.9, 0.72, 0.8);
    crewGroup.add(worker);
    crewGroup.visible = false;
    scene.add(crewGroup);

    // Green Verification Marker
    const greenMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 1),
      new THREE.MeshStandardMaterial({ color: 0x087f5b, emissive: 0x10b981, emissiveIntensity: 0.35 })
    );
    greenMarker.position.set(0, 1.6, 0.3);
    greenMarker.scale.set(0.01, 0.01, 0.01);
    scene.add(greenMarker);

    function tween(target, props) {
      if (window.gsap) {
        window.gsap.to(target, Object.assign({ duration: 0.75, ease: "power2.out" }, props));
      } else {
        Object.assign(target, props);
      }
    }

    sceneHooks = {
      goToStage(stage) {
        // Stage 0: Report
        if (stage === 0) {
          crewGroup.visible = false;
          tween(redMarker.scale, { x: 1, y: 1, z: 1 });
          tween(signalRing.material, { opacity: 0.15 });
          tween(truck.position, { x: -8.5 });
          tween(freshAsphalt.scale, { x: 0.01, z: 0.01 });
          tween(greenMarker.scale, { x: 0.01, y: 0.01, z: 0.01 });
        }
        // Stage 1: Review
        if (stage === 1) {
          crewGroup.visible = false;
          tween(redMarker.scale, { x: 1.15, y: 1.15, z: 1.15 });
          tween(signalRing.material, { opacity: 0.85 });
          tween(truck.position, { x: -4.6 });
          tween(freshAsphalt.scale, { x: 0.01, z: 0.01 });
          tween(greenMarker.scale, { x: 0.01, y: 0.01, z: 0.01 });
        }
        // Stage 2: Repair
        if (stage === 2) {
          crewGroup.visible = true;
          tween(redMarker.scale, { x: 0.01, y: 0.01, z: 0.01 });
          tween(signalRing.material, { opacity: 0 });
          tween(truck.position, { x: -2.2 });
          tween(freshAsphalt.scale, { x: 0.75, z: 0.75 });
          tween(greenMarker.scale, { x: 0.01, y: 0.01, z: 0.01 });
        }
        // Stage 3: Resolve
        if (stage === 3) {
          crewGroup.visible = false;
          tween(redMarker.scale, { x: 0.01, y: 0.01, z: 0.01 });
          tween(signalRing.material, { opacity: 0 });
          tween(truck.position, { x: 8.5 });
          tween(freshAsphalt.scale, { x: 1.05, z: 1.05 });
          tween(greenMarker.scale, { x: 1.1, y: 1.1, z: 1.1 });
        }
      },
    };

    sceneHooks.goToStage(currentStage);

    let isInViewport = true;
    const visObs = new IntersectionObserver(
      (entries) => { isInViewport = entries[0].isIntersecting; },
      { threshold: 0.05 }
    );
    visObs.observe(container);

    window.addEventListener("resize", () => {
      const nw = container.clientWidth || 560;
      const nh = container.clientHeight || 360;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      if (!isInViewport) return;
      const t = clock.getElapsedTime();
      redMarker.rotation.y = t * 1.1;
      greenMarker.rotation.y = t * 1.1;
      renderer.render(scene, camera);
    }
    animate();

    window.addEventListener("beforeunload", () => {
      if (autoTimer) clearInterval(autoTimer);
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
