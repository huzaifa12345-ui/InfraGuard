import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import { Link } from "react-router-dom";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Button,
  ErrorState,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchAdminComplaints, type AdminComplaintRow } from "@/services/adminService";
import { env } from "@/utils/env";

function buildMarkerIcon(category: string, status: string): L.DivIcon {
  const statusColor =
    status === "resolved"
      ? "#176B65"
      : status === "in_progress" || status === "work_submitted"
        ? "#E7A83E"
        : status === "assigned"
          ? "#142C3B"
          : "#C84A4A";
  const shape = category === "drainage" ? "4px" : "9999px";
  return L.divIcon({
    className: "infraguard-admin-marker",
    html: `<div style="width:22px;height:22px;border-radius:${shape};background:${statusColor};border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(20,44,59,0.35);"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

export function AdminMapPage() {
  const [complaints, setComplaints] = useState<AdminComplaintRow[]>([]);
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setComplaints(await fetchAdminComplaints({ limit: 100 }));
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(
    () =>
      complaints.filter((c) => {
        if (category !== "all" && c.category !== category) return false;
        if (status !== "all" && c.status !== status) return false;
        return true;
      }),
    [complaints, category, status],
  );

  const center: [number, number] =
    filtered.length > 0
      ? [filtered[0].latitude, filtered[0].longitude]
      : [env.defaultMapLat, env.defaultMapLng];

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Infrastructure Map"
        description="Geospatial view of road (circles) and drainage (squares) complaints color-coded by status."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Infrastructure Map" },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 shadow-civic">
        <div className="flex flex-wrap gap-3">
          <div className="w-44">
            <Select
              aria-label="Filter map category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[
                { value: "all", label: "All Categories" },
                { value: "road_repair", label: "Road Repair (Circle)" },
                { value: "drainage", label: "Drainage (Square)" },
                { value: "other", label: "Other" },
              ]}
            />
          </div>
          <div className="w-44">
            <Select
              aria-label="Filter map status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              options={[
                { value: "all", label: "All Statuses" },
                { value: "pending", label: "Pending" },
                { value: "assigned", label: "Assigned" },
                { value: "in_progress", label: "In Progress" },
                { value: "resolved", label: "Resolved" },
              ]}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-destructive" /> Pending
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-navy" /> Assigned
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-amber-civic" /> In Progress
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-primary" /> Resolved
          </span>
        </div>
      </div>

      {error && <ErrorState title="Map data error" message={error} onRetry={() => void load()} />}

      {isLoading ? (
        <Skeleton className="h-[460px] w-full" />
      ) : (
        <div className="h-[480px] w-full overflow-hidden rounded-lg border bg-card shadow-civic">
          <MapContainer center={center} zoom={13} className="z-0 h-full w-full">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {filtered.map((c) => (
              <Marker
                key={c.complaint_code}
                position={[c.latitude, c.longitude]}
                icon={buildMarkerIcon(c.category, c.status)}
              >
                <Popup>
                  <div className="min-w-[190px] space-y-2 p-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-navy">{c.complaint_code}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="font-medium text-charcoal">{c.title}</p>
                    <p className="capitalize text-muted-foreground">
                      {c.category.replace(/_/g, " ")} &middot; {c.priority}
                    </p>
                    <Button size="sm" className="w-full" asChild>
                      <Link to={`/admin/complaints/${c.complaint_code}`}>Open Detail</Link>
                    </Button>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}
    </PageTransition>
  );
}
