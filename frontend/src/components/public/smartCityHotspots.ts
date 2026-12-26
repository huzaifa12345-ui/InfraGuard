export type HotspotId = "road" | "drainage" | "maintenance" | "inspection";

export interface HotspotDefinition {
  id: HotspotId;
  title: string;
  subtitle: string;
  description: string;
  position: [number, number, number];
  focusTarget: [number, number, number];
}

export const CITY_HOTSPOTS: HotspotDefinition[] = [
  {
    id: "road",
    title: "Road Infrastructure",
    subtitle: "Surface & Pavement Monitoring",
    description:
      "Road repair management, pothole reporting, and damaged road monitoring across primary intersections and neighborhood streets.",
    position: [-1.45, 0.28, 0.35],
    focusTarget: [-1.2, 0.0, 0.2],
  },
  {
    id: "drainage",
    title: "Stormwater Drainage",
    subtitle: "Underground Pipe Network",
    description:
      "Blocked drain reporting, curbside catch-basin maintenance, and waterlogging management backed by underground pipe connectivity.",
    position: [0.45, -0.46, 3.18],
    focusTarget: [0.8, -0.35, 2.4],
  },
  {
    id: "maintenance",
    title: "Maintenance Zone",
    subtitle: "Active Field Crew Dispatch",
    description:
      "Worker assignment, on-site safety coordination, repair progress tracking, and photographic completion evidence.",
    position: [0.35, 0.45, 1.55],
    focusTarget: [0.3, 0.1, 1.4],
  },
  {
    id: "inspection",
    title: "Inspection Point",
    subtitle: "Manhole & Chamber Access",
    description:
      "Infrastructure inspection chambers, underground pipe integrity checks, and auditable maintenance verification.",
    position: [2.5, 0.14, 2.35],
    focusTarget: [2.1, -0.1, 2.1],
  },
];
