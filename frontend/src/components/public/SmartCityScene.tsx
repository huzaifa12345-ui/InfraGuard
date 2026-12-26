import { useEffect, useMemo, useRef, type ComponentRef } from "react";
import { ContactShadows, Environment, Html, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CITY_HOTSPOTS, type HotspotId } from "@/components/public/smartCityHotspots";
import { createSmartCityTextures, type SmartCityTextures } from "@/components/public/smartCityTextures";

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>;

export interface SmartCitySceneProps {
  reducedMotion: boolean;
  autoRotate: boolean;
  activeHotspot: HotspotId | null;
  cameraCommand: { type: "zoom-in" | "zoom-out" | "reset"; seq: number } | null;
  onUserInteract: () => void;
  onSelectHotspot: (id: HotspotId) => void;
  onReady?: () => void;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(9.2, 6.5, 9.8);
const DEFAULT_TARGET = new THREE.Vector3(0, -0.35, 0.15);

/** Detailed multi-part architectural building with lobby, windows, balconies, and rooftop equipment. */
function ArchitecturalBuilding({
  position,
  width,
  height,
  depth,
  facadeTex,
  baseColor = "#142C3B",
  trimColor = "#E5ECEA",
  accentTeal = false,
  balconies = false,
  solarPanels = false,
}: {
  position: [number, number, number];
  width: number;
  height: number;
  depth: number;
  facadeTex: THREE.CanvasTexture;
  baseColor?: string;
  trimColor?: string;
  accentTeal?: boolean;
  balconies?: boolean;
  solarPanels?: boolean;
}) {
  const lobbyH = 0.42;
  const upperH = Math.max(0.6, height - lobbyH);

  return (
    <group position={position}>
      {/* Ground-floor architectural lobby podium */}
      <mesh position={[0, lobbyH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width * 0.96, lobbyH, depth * 0.96]} />
        <meshStandardMaterial color={baseColor} roughness={0.55} metalness={0.15} />
      </mesh>
      {/* Recessed glass entrance door */}
      <mesh position={[0, lobbyH * 0.42, depth * 0.485]}>
        <boxGeometry args={[width * 0.34, lobbyH * 0.72, 0.03]} />
        <meshPhysicalMaterial color="#5A8EA0" roughness={0.12} metalness={0.2} clearcoat={0.8} />
      </mesh>
      {/* Entrance canopy */}
      <mesh position={[0, lobbyH - 0.03, depth * 0.54]} castShadow>
        <boxGeometry args={[width * 0.44, 0.04, 0.18]} />
        <meshStandardMaterial color={accentTeal ? "#176B65" : "#263746"} roughness={0.4} metalness={0.35} />
      </mesh>

      {/* Main upper facade volume with window texture */}
      <mesh position={[0, lobbyH + upperH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, upperH, depth]} />
        <meshStandardMaterial map={facadeTex} roughness={0.36} metalness={0.12} />
      </mesh>

      {/* Optional architectural balconies with railings */}
      {balconies &&
        [0.35, 0.68].map((ratio, idx) => (
          <group key={idx} position={[0, lobbyH + upperH * ratio, depth / 2 + 0.07]}>
            <mesh castShadow>
              <boxGeometry args={[width * 0.66, 0.04, 0.14]} />
              <meshStandardMaterial color={trimColor} roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.06, 0.06]}>
              <boxGeometry args={[width * 0.66, 0.08, 0.015]} />
              <meshPhysicalMaterial
                color="#7FB0C0"
                transparent
                opacity={0.55}
                roughness={0.1}
                metalness={0.1}
              />
            </mesh>
          </group>
        ))}

      {/* Roof cornice & parapet walls */}
      <mesh position={[0, height + 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.06, 0.08, depth + 0.06]} />
        <meshStandardMaterial color={trimColor} roughness={0.65} />
      </mesh>
      <mesh position={[0, height + 0.09, 0]}>
        <boxGeometry args={[width - 0.12, 0.04, depth - 0.12]} />
        <meshStandardMaterial color="#8E9BA1" roughness={0.9} />
      </mesh>

      {/* Rooftop elevator penthouse & HVAC units */}
      <mesh position={[-width * 0.2, height + 0.22, -depth * 0.16]} castShadow>
        <boxGeometry args={[width * 0.34, 0.24, depth * 0.32]} />
        <meshStandardMaterial color={trimColor} roughness={0.6} />
      </mesh>
      <mesh position={[width * 0.22, height + 0.16, -depth * 0.2]} castShadow>
        <boxGeometry args={[0.24, 0.12, 0.2]} />
        <meshStandardMaterial color="#7C8A92" roughness={0.5} metalness={0.4} />
      </mesh>

      {/* Optional rooftop solar array */}
      {solarPanels && (
        <group position={[width * 0.12, height + 0.14, depth * 0.18]} rotation={[0.25, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[width * 0.45, 0.02, depth * 0.26]} />
            <meshStandardMaterial color="#163547" roughness={0.2} metalness={0.55} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Natural multi-cluster architectural tree with tapered trunk and layered canopy. */
function ArchitecturalTree({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      {/* Stone tree pit border */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[0.36, 0.04, 0.36]} />
        <meshStandardMaterial color="#B5C0BC" roughness={0.85} />
      </mesh>
      {/* Soil mulch */}
      <mesh position={[0, 0.042, 0]}>
        <boxGeometry args={[0.28, 0.01, 0.28]} />
        <meshStandardMaterial color="#594A3D" roughness={0.95} />
      </mesh>
      {/* Tapered organic trunk */}
      <mesh position={[0, 0.24, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.048, 0.42, 10]} />
        <meshStandardMaterial color="#5D493A" roughness={0.92} />
      </mesh>
      {/* Layered natural foliage clusters */}
      <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.23, 2]} />
        <meshStandardMaterial color="#3F6F58" roughness={0.85} />
      </mesh>
      <mesh position={[0.13, 0.46, 0.08]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.16, 2]} />
        <meshStandardMaterial color="#4D8066" roughness={0.85} />
      </mesh>
      <mesh position={[-0.12, 0.49, -0.07]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.17, 2]} />
        <meshStandardMaterial color="#345E4A" roughness={0.85} />
      </mesh>
      <mesh position={[0.02, 0.65, -0.04]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.14, 2]} />
        <meshStandardMaterial color="#54886D" roughness={0.85} />
      </mesh>
    </group>
  );
}

/** Realistic curved municipal streetlight with glowing LED head. */
function StreetLight({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.46, 0]} castShadow>
        <cylinderGeometry args={[0.018, 0.028, 0.92, 10]} />
        <meshStandardMaterial color="#253642" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0.13, 0.9, 0]} rotation={[0, 0, -Math.PI / 2.2]}>
        <cylinderGeometry args={[0.014, 0.016, 0.28, 8]} />
        <meshStandardMaterial color="#253642" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0.25, 0.88, 0]}>
        <boxGeometry args={[0.12, 0.03, 0.06]} />
        <meshStandardMaterial
          color="#FFF7E2"
          emissive="#F2D08A"
          emissiveIntensity={0.45}
          roughness={0.3}
        />
      </mesh>
    </group>
  );
}

/** Detailed miniature InfraGuard utility maintenance van parked next to the work zone. */
function MaintenanceVan({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, 0.12, 0]}>
      {/* Chassis body */}
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.22, 0.78]} />
        <meshStandardMaterial color="#F7F9F8" roughness={0.35} metalness={0.15} />
      </mesh>
      {/* InfraGuard Teal civic stripe */}
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[0.388, 0.05, 0.72]} />
        <meshStandardMaterial color="#176B65" roughness={0.4} />
      </mesh>
      {/* Windshield */}
      <mesh position={[0, 0.2, 0.31]} rotation={[-0.25, 0, 0]}>
        <boxGeometry args={[0.34, 0.11, 0.18]} />
        <meshPhysicalMaterial color="#1E3F54" roughness={0.1} metalness={0.2} clearcoat={0.9} />
      </mesh>
      {/* Amber safety roof beacon */}
      <mesh position={[0, 0.29, 0.12]}>
        <boxGeometry args={[0.14, 0.04, 0.06]} />
        <meshStandardMaterial
          color="#E7A83E"
          emissive="#E7A83E"
          emissiveIntensity={0.55}
          roughness={0.3}
        />
      </mesh>
      {/* 4 Wheels */}
      {[
        [-0.19, 0.06, 0.24],
        [0.19, 0.06, 0.24],
        [-0.19, 0.06, -0.24],
        [0.19, 0.06, -0.24],
      ].map(([x, y, z], idx) => (
        <mesh key={idx} position={[x, y, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.06, 0.06, 0.04, 14]} />
          <meshStandardMaterial color="#1C2329" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

/** Realistic zebra pedestrian crossing stripes. */
function Crosswalk({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[-0.44, -0.22, 0, 0.22, 0.44].map((x, idx) => (
        <mesh key={idx} position={[x, 0.005, 0]} receiveShadow>
          <boxGeometry args={[0.11, 0.006, 0.42]} />
          <meshStandardMaterial color="#EDF1F0" roughness={0.75} />
        </mesh>
      ))}
    </group>
  );
}

/** Underground stormwater cutaway: trunk pipes, collar joints, lateral drains, water stream, and inspection chamber. */
function UndergroundDrainageCutaway({
  textures,
  reducedMotion,
}: {
  textures: SmartCityTextures;
  reducedMotion: boolean;
}) {
  const waterStreamRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!waterStreamRef.current || reducedMotion) return;
    const mat = waterStreamRef.current.material as THREE.MeshPhysicalMaterial;
    mat.opacity = 0.72 + Math.sin(state.clock.elapsedTime * 2.2) * 0.08;
  });

  return (
    <group>
      {/* Main Concrete Stormwater Trunk Pipe (running East-West under road, exposed on front-right cutaway) */}
      <mesh position={[0.45, -0.42, 2.85]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.24, 5.4, 24]} />
        <meshStandardMaterial color="#8A959A" roughness={0.75} metalness={0.08} />
      </mesh>
      {/* Pipe collar joints along main trunk */}
      {[-1.6, -0.4, 0.8, 2.0].map((x) => (
        <mesh key={`collar-${x}`} position={[x, -0.42, 2.85]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.28, 0.28, 0.14, 24]} />
          <meshStandardMaterial color="#707C82" roughness={0.7} />
        </mesh>
      ))}
      {/* Open cutaway half-section revealing flowing teal stormwater inside pipe */}
      <mesh position={[1.15, -0.42, 3.06]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.19, 0.19, 2.1, 20, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#3A4952" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={waterStreamRef} position={[1.15, -0.49, 3.04]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.14, 2.08, 16]} />
        <meshPhysicalMaterial
          color="#176B65"
          emissive="#176B65"
          emissiveIntensity={0.18}
          roughness={0.12}
          metalness={0.1}
          transparent
          opacity={0.78}
          clearcoat={0.9}
        />
      </mesh>

      {/* Secondary North-South feeder trunk pipe */}
      <mesh position={[0.62, -0.46, 0.4]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 4.8, 20]} />
        <meshStandardMaterial color="#7C888E" roughness={0.75} />
      </mesh>

      {/* Lateral catch-basin drop pipes connecting curbside storm grates down into main trunk */}
      {[
        [0.62, -0.18, 2.45],
        [-0.62, -0.18, 2.45],
        [1.55, -0.18, 2.65],
      ].map(([x, y, z], idx) => (
        <mesh key={`drop-${idx}`} position={[x, y, z]}>
          <cylinderGeometry args={[0.075, 0.075, 0.44, 14]} />
          <meshStandardMaterial color="#65737A" roughness={0.65} metalness={0.2} />
        </mesh>
      ))}

      {/* Cylindrical Concrete Underground Inspection Chamber (Manhole Shaft) */}
      <group position={[2.25, -0.32, 2.45]}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[0.38, 0.42, 0.72, 24]} />
          <meshStandardMaterial color="#96A1A5" roughness={0.8} />
        </mesh>
        {/* Cutaway interior dark shaft lining */}
        <mesh position={[0.14, 0, 0.14]}>
          <cylinderGeometry args={[0.26, 0.28, 0.68, 18]} />
          <meshStandardMaterial color="#25333C" roughness={0.85} />
        </mesh>
        {/* Metallic inspection ladder rungs */}
        {[-0.2, -0.05, 0.1, 0.24].map((y, idx) => (
          <mesh key={idx} position={[0.25, y, 0.26]}>
            <boxGeometry args={[0.14, 0.022, 0.022]} />
            <meshStandardMaterial color="#E7A83E" metalness={0.6} roughness={0.35} />
          </mesh>
        ))}
        {/* Cast-iron manhole cover sitting on surface */}
        <mesh position={[0, 0.37, 0]} castShadow>
          <cylinderGeometry args={[0.24, 0.25, 0.035, 20]} />
          <meshStandardMaterial
            map={textures.grateMap}
            color="#4C5A64"
            metalness={0.72}
            roughness={0.35}
          />
        </mesh>
      </group>
    </group>
  );
}

/** Interactive 3D Scene Content + Smooth Camera Rig + Hotspots. */
function SmartCityWorld({
  reducedMotion,
  autoRotate,
  activeHotspot,
  cameraCommand,
  onUserInteract,
  onSelectHotspot,
  onReady,
}: SmartCitySceneProps) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const desiredTarget = useRef<THREE.Vector3 | null>(null);
  const desiredCameraPos = useRef<THREE.Vector3 | null>(null);
  const cityGroupRef = useRef<THREE.Group>(null);
  const entranceProgress = useRef(reducedMotion ? 1 : 0);

  const textures = useMemo(() => createSmartCityTextures(), []);

  useEffect(() => {
    onReady?.();
    return () => {
      textures.dispose();
    };
  }, [textures, onReady]);

  // Handle programmatic Zoom In / Zoom Out / Reset commands from toolbar buttons
  useEffect(() => {
    if (!cameraCommand || !controlsRef.current) return;
    const controls = controlsRef.current;

    if (cameraCommand.type === "reset") {
      desiredCameraPos.current = DEFAULT_CAMERA_POS.clone();
      desiredTarget.current = DEFAULT_TARGET.clone();
      return;
    }

    const offset = camera.position.clone().sub(controls.target);
    const factor = cameraCommand.type === "zoom-in" ? 0.8 : 1.24;
    const nextLength = THREE.MathUtils.clamp(offset.length() * factor, 5.2, 16.5);
    offset.setLength(nextLength);
    desiredCameraPos.current = controls.target.clone().add(offset);
  }, [cameraCommand, camera]);

  // Smoothly pan target slightly toward selected hotspot
  useEffect(() => {
    if (!activeHotspot) return;
    const spot = CITY_HOTSPOTS.find((h) => h.id === activeHotspot);
    if (spot) {
      desiredTarget.current = new THREE.Vector3(...spot.focusTarget);
    }
  }, [activeHotspot]);

  useFrame((_, delta) => {
    // Subtle smooth entrance scale-in on initial load
    if (cityGroupRef.current && entranceProgress.current < 1) {
      entranceProgress.current = Math.min(1, entranceProgress.current + delta * 1.9);
      const eased = 1 - Math.pow(1 - entranceProgress.current, 3);
      const scale = 0.94 + eased * 0.06;
      cityGroupRef.current.scale.setScalar(scale);
    }

    const controls = controlsRef.current;
    if (!controls) return;

    if (desiredCameraPos.current) {
      camera.position.lerp(desiredCameraPos.current, Math.min(delta * 5, 0.18));
      if (camera.position.distanceTo(desiredCameraPos.current) < 0.04) {
        desiredCameraPos.current = null;
      }
    }

    if (desiredTarget.current) {
      controls.target.lerp(desiredTarget.current, Math.min(delta * 5, 0.18));
      if (controls.target.distanceTo(desiredTarget.current) < 0.03) {
        desiredTarget.current = null;
      }
    }
    controls.update();
  });

  return (
    <>
      {/* Architectural Studio Environment Lighting (Zero external HDRI network calls) */}
      <Environment resolution={256}>
        <Lightformer
          form="rect"
          intensity={1.7}
          color="#FFFFFF"
          position={[0, 8, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[14, 14, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#DDF0EC"
          position={[-8, 4, 6]}
          rotation={[0, Math.PI / 3, 0]}
          scale={[8, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#FFF3DE"
          position={[8, 5, -5]}
          rotation={[0, -Math.PI / 2.5, 0]}
          scale={[10, 6, 1]}
        />
      </Environment>

      <ambientLight intensity={0.45} />
      <hemisphereLight args={["#F5F9F8", "#A7B5B0", 0.55]} />
      <directionalLight
        position={[9, 13, 8]}
        intensity={1.35}
        color="#FFFDF8"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={2}
        shadow-camera-far={30}
        shadow-camera-left={-6.5}
        shadow-camera-right={6.5}
        shadow-camera-top={6.5}
        shadow-camera-bottom={-6.5}
        shadow-bias={-0.0005}
      />

      {/* Full 360-degree OrbitControls */}
      <OrbitControls
        ref={controlsRef}
        target={[DEFAULT_TARGET.x, DEFAULT_TARGET.y, DEFAULT_TARGET.z]}
        enableDamping
        dampingFactor={0.06}
        enablePan={false}
        minDistance={5.2}
        maxDistance={16.5}
        minPolarAngle={0.32}
        maxPolarAngle={Math.PI / 2.08}
        autoRotate={autoRotate && !reducedMotion}
        autoRotateSpeed={0.55}
        onStart={() => {
          desiredCameraPos.current = null;
          desiredTarget.current = null;
          onUserInteract();
        }}
      />

      <group ref={cityGroupRef} position={[0, 0.05, 0]}>
        {/* Geotechnical Stratified Earth Plinth (Main block + cutaway notch at front-right) */}
        <mesh position={[-0.75, -0.52, -0.15]} receiveShadow>
          <boxGeometry args={[6.1, 1.04, 6.9]} />
          <meshStandardMaterial map={textures.soilCutawayMap} roughness={0.92} />
        </mesh>
        <mesh position={[2.75, -0.52, -1.25]} receiveShadow>
          <boxGeometry args={[1.1, 1.04, 4.7]} />
          <meshStandardMaterial map={textures.soilCutawayMap} roughness={0.92} />
        </mesh>
        {/* Architectural Dark Navy Plinth Base Frame */}
        <mesh position={[0, -1.1, 0]} receiveShadow>
          <boxGeometry args={[7.8, 0.16, 7.4]} />
          <meshStandardMaterial color="#142C3B" roughness={0.55} metalness={0.2} />
        </mesh>

        {/* Underground Stormwater Drainage Cutaway System */}
        <UndergroundDrainageCutaway textures={textures} reducedMotion={reducedMotion} />

        {/* Concrete Sidewalk Blocks (4 Urban Quadrants) */}
        {[
          [-2.3, 0.04, -2.0, 2.8, 2.8],
          [2.05, 0.04, -2.0, 2.5, 2.8],
          [-2.3, 0.04, 1.9, 2.8, 2.6],
          [2.05, 0.04, 1.25, 2.5, 1.3],
        ].map(([x, y, z, w, d], idx) => (
          <mesh key={`sidewalk-${idx}`} position={[x, y, z]} receiveShadow>
            <boxGeometry args={[w, 0.08, d]} />
            <meshStandardMaterial map={textures.concreteMap} roughness={0.85} />
          </mesh>
        ))}

        {/* Realistic Textured Asphalt Crossroad Network */}
        <mesh position={[-0.05, 0.02, -0.15]} receiveShadow>
          <boxGeometry args={[1.7, 0.04, 6.9]} />
          <meshStandardMaterial
            map={textures.asphaltMap}
            roughnessMap={textures.asphaltRoughness}
            roughness={0.9}
          />
        </mesh>
        <mesh position={[-0.2, 0.02, -0.05]} receiveShadow>
          <boxGeometry args={[7.1, 0.04, 1.7]} />
          <meshStandardMaterial
            map={textures.asphaltMap}
            roughnessMap={textures.asphaltRoughness}
            roughness={0.9}
          />
        </mesh>

        {/* Dashed Road Lane Markings */}
        {[-2.85, -1.95, 1.45, 2.35].map((z) => (
          <mesh key={`dash-z-${z}`} position={[-0.05, 0.044, z]}>
            <boxGeometry args={[0.055, 0.004, 0.42]} />
            <meshStandardMaterial color="#E7A83E" roughness={0.6} />
          </mesh>
        ))}
        {[-2.95, -2.05, 1.55, 2.45].map((x) => (
          <mesh key={`dash-x-${x}`} position={[x, 0.044, -0.05]}>
            <boxGeometry args={[0.42, 0.004, 0.055]} />
            <meshStandardMaterial color="#E7A83E" roughness={0.6} />
          </mesh>
        ))}

        {/* Zebra Pedestrian Crosswalks at Intersection */}
        <Crosswalk position={[-0.05, 0.042, -1.1]} />
        <Crosswalk position={[-0.05, 0.042, 1.0]} />
        <Crosswalk position={[-1.15, 0.042, -0.05]} rotationY={Math.PI / 2} />
        <Crosswalk position={[1.05, 0.042, -0.05]} rotationY={Math.PI / 2} />

        {/* Recessed Metallic Roadside Storm Drain Grates */}
        {[
          [-0.78, 0.044, 1.75],
          [0.68, 0.044, 2.25],
          [0.68, 0.044, -1.65],
          [-1.75, 0.044, 0.68],
          [1.65, 0.044, -0.78],
        ].map(([x, y, z], idx) => (
          <mesh key={`grate-${idx}`} position={[x, y, z]} receiveShadow>
            <boxGeometry args={[0.18, 0.012, 0.34]} />
            <meshStandardMaterial
              map={textures.grateMap}
              metalness={0.75}
              roughness={0.32}
            />
          </mesh>
        ))}

        {/* Road Maintenance Zone (Excavated Patch + Barricades + Cones + Utility Van) */}
        <group position={[0.32, 0.044, 1.65]}>
          {/* Asphalt repair patch */}
          <mesh receiveShadow>
            <boxGeometry args={[0.62, 0.014, 0.72]} />
            <meshStandardMaterial color="#4B535A" roughness={0.96} />
          </mesh>
          {/* Compacted gravel interior */}
          <mesh position={[0, 0.008, 0]}>
            <boxGeometry args={[0.44, 0.01, 0.5]} />
            <meshStandardMaterial color="#7C766C" roughness={0.98} />
          </mesh>
          {/* Safety Barricade */}
          <mesh position={[0, 0.13, -0.44]} castShadow>
            <boxGeometry args={[0.62, 0.12, 0.04]} />
            <meshStandardMaterial color="#E7A83E" roughness={0.45} />
          </mesh>
          {/* Traffic Cones */}
          {[
            [-0.36, 0.08, -0.2],
            [0.36, 0.08, -0.2],
            [-0.36, 0.08, 0.38],
            [0.36, 0.08, 0.38],
          ].map(([x, y, z], i) => (
            <mesh key={`cone-${i}`} position={[x, y, z]} castShadow>
              <coneGeometry args={[0.052, 0.16, 12]} />
              <meshStandardMaterial color="#E7A83E" roughness={0.4} />
            </mesh>
          ))}
        </group>
        <MaintenanceVan position={[-0.35, 0.04, 2.25]} />

        {/* 6 Detailed Architectural Buildings */}
        {/* 1. Primary Civic Tower (Deep Navy Glass Curtain) */}
        <ArchitecturalBuilding
          position={[-2.45, 0.08, -2.2]}
          width={1.55}
          height={2.45}
          depth={1.45}
          facadeTex={textures.glassFacadeNavy}
          baseColor="#142C3B"
          accentTeal
          solarPanels
        />
        {/* 2. Municipal Annex (White & Teal Glass) */}
        <ArchitecturalBuilding
          position={[-1.35, 0.08, -2.55]}
          width={0.95}
          height={1.45}
          depth={0.95}
          facadeTex={textures.glassFacadeLight}
          baseColor="#176B65"
          balconies
        />
        {/* 3. Commercial Office Block (NE Quadrant) */}
        <ArchitecturalBuilding
          position={[2.15, 0.08, -2.15]}
          width={1.5}
          height={2.05}
          depth={1.35}
          facadeTex={textures.glassFacadeLight}
          baseColor="#1E3F54"
          accentTeal
          solarPanels
        />
        {/* 4. Low-Rise Civic Center (NE Corner) */}
        <ArchitecturalBuilding
          position={[1.7, 0.08, -1.1]}
          width={0.9}
          height={1.05}
          depth={0.75}
          facadeTex={textures.residentialFacade}
          baseColor="#263746"
        />
        {/* 5. Modern Residential Block with Balconies (SW Quadrant) */}
        <ArchitecturalBuilding
          position={[-2.35, 0.08, 1.95]}
          width={1.65}
          height={1.55}
          depth={1.25}
          facadeTex={textures.residentialFacade}
          baseColor="#263746"
          balconies
        />
        {/* 6. Teal Accent Mixed-Use Building (SE Quadrant behind cutaway) */}
        <ArchitecturalBuilding
          position={[2.25, 0.08, 1.2]}
          width={1.35}
          height={1.35}
          depth={0.95}
          facadeTex={textures.glassFacadeNavy}
          baseColor="#176B65"
          accentTeal
        />

        {/* Civic Pocket Green Lawn (SW Plaza) */}
        <mesh position={[-1.4, 0.085, 1.2]} receiveShadow>
          <boxGeometry args={[0.9, 0.02, 0.85]} />
          <meshStandardMaterial color="#588068" roughness={0.92} />
        </mesh>

        {/* Streetlights & Traffic Signal */}
        <StreetLight position={[-1.02, 0.08, -1.45]} rotationY={0} />
        <StreetLight position={[0.92, 0.08, 1.25]} rotationY={Math.PI} />
        <StreetLight position={[-1.85, 0.08, 0.92]} rotationY={-Math.PI / 2} />
        <StreetLight position={[1.75, 0.08, -1.02]} rotationY={Math.PI / 2} />

        {/* Traffic Signal Pole at Intersection */}
        <group position={[-0.98, 0.08, 0.95]}>
          <mesh position={[0, 0.42, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.03, 0.84, 10]} />
            <meshStandardMaterial color="#1E2C36" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.72, -0.05]} castShadow>
            <boxGeometry args={[0.09, 0.24, 0.08]} />
            <meshStandardMaterial color="#142C3B" roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.78, -0.095]}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshStandardMaterial color="#C84A4A" emissive="#C84A4A" emissiveIntensity={0.6} />
          </mesh>
          <mesh position={[0, 0.72, -0.095]}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshStandardMaterial color="#E7A83E" emissive="#E7A83E" emissiveIntensity={0.5} />
          </mesh>
          <mesh position={[0, 0.66, -0.095]}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshStandardMaterial color="#176B65" emissive="#2BB59D" emissiveIntensity={0.6} />
          </mesh>
        </group>

        {/* Natural Architectural Trees */}
        <ArchitecturalTree position={[-1.38, 0.08, 1.22]} scale={1.05} />
        <ArchitecturalTree position={[-2.95, 0.08, 0.95]} scale={0.92} />
        <ArchitecturalTree position={[-1.25, 0.08, 2.75]} scale={0.88} />
        <ArchitecturalTree position={[1.25, 0.08, -2.75]} scale={1.0} />
        <ArchitecturalTree position={[2.85, 0.08, -1.15]} scale={0.86} />

        {/* 4 Interactive 3D Infrastructure Hotspots */}
        {CITY_HOTSPOTS.map((spot) => {
          const isSelected = activeHotspot === spot.id;
          return (
            <Html
              key={spot.id}
              position={spot.position}
              center
              zIndexRange={[15, 0]}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectHotspot(spot.id);
                }}
                aria-label={`Inspect ${spot.title}`}
                aria-pressed={isSelected}
                className={`group flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight shadow-civic transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isSelected
                    ? "scale-105 border-white bg-navy text-white shadow-civic-md"
                    : "border-primary/45 bg-white/95 text-navy backdrop-blur-sm hover:scale-105 hover:border-primary hover:bg-primary hover:text-white"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    isSelected ? "bg-amber-civic" : "bg-primary group-hover:bg-white"
                  }`}
                />
                <span>{spot.title}</span>
              </button>
            </Html>
          );
        })}
      </group>

      {/* Soft Architectural Ground Contact Shadow */}
      <ContactShadows
        position={[0, -1.19, 0]}
        opacity={0.32}
        scale={16}
        blur={2.4}
        far={5}
        color="#142C3B"
      />
    </>
  );
}

export default function SmartCityScene(props: SmartCitySceneProps) {
  const isCompactViewport =
    typeof window !== "undefined" ? window.innerWidth < 768 : false;

  return (
    <Canvas
      shadows
      dpr={isCompactViewport ? [1, 1.25] : [1, 1.5]}
      camera={{
        position: [DEFAULT_CAMERA_POS.x, DEFAULT_CAMERA_POS.y, DEFAULT_CAMERA_POS.z],
        fov: 34,
        near: 0.1,
        far: 60,
      }}
      gl={{
        antialias: true,
        alpha: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.04,
        powerPreference: "high-performance",
      }}
      className="h-full w-full cursor-grab active:cursor-grabbing"
    >
      <SmartCityWorld {...props} />
    </Canvas>
  );
}
