import { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FieldWrapper,
  Input,
  PageHeader,
  Select,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  downloadAdminFile,
  fetchAdminWorkers,
  type AdminWorkerItem,
} from "@/services/adminService";

export function AdminReportsPage() {
  const { pushToast } = useToast();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [zone, setZone] = useState("");
  const [workers, setWorkers] = useState<AdminWorkerItem[]>([]);
  const [workerId, setWorkerId] = useState<string>("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminWorkers()
      .then((list) => {
        setWorkers(list);
        if (list[0]) setWorkerId(String(list[0].id));
      })
      .catch(() => undefined);
  }, []);

  const triggerDownload = async (
    key: string,
    path: string,
    filename: string,
    params?: Record<string, string | number>,
  ) => {
    setBusyKey(key);
    try {
      await downloadAdminFile(path, filename, params);
      pushToast({ title: "Report downloaded", description: filename, tone: "success" });
    } catch (err) {
      pushToast({ title: "Download failed", description: extractApiErrorMessage(err), tone: "error" });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Reports & Exports"
        description="Generate admin-only ReportLab PDFs and CSV datasets directly from the live database."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Reports" },
        ]}
      />

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {/* Monthly Report */}
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              Monthly Complaint Report
            </CardTitle>
            <CardDescription>Status summary PDF for a selected calendar month</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <FieldWrapper id="rep-year" label="Year">
                <Input
                  id="rep-year"
                  type="number"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                />
              </FieldWrapper>
              <FieldWrapper id="rep-month" label="Month">
                <Input
                  id="rep-month"
                  type="number"
                  min={1}
                  max={12}
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                />
              </FieldWrapper>
            </div>
            <Button
              size="sm"
              className="w-full"
              isLoading={busyKey === "monthly"}
              onClick={() =>
                void triggerDownload(
                  "monthly",
                  "/reports/monthly.pdf",
                  `infraguard-monthly-${year}-${String(month).padStart(2, "0")}.pdf`,
                  { year, month },
                )
              }
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Monthly PDF
            </Button>
          </CardContent>
        </Card>

        {/* Road Repair Report */}
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="text-base">Road Repair Report</CardTitle>
            <CardDescription>Filtered export of all road damage complaints</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button
              size="sm"
              className="w-full"
              isLoading={busyKey === "road-pdf"}
              onClick={() =>
                void triggerDownload("road-pdf", "/reports/complaints.pdf", "infraguard-road-repair.pdf", {
                  category: "road_repair",
                })
              }
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Road Repair PDF
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              isLoading={busyKey === "road-csv"}
              onClick={() =>
                void triggerDownload("road-csv", "/reports/complaints.csv", "infraguard-road-repair.csv", {
                  category: "road_repair",
                })
              }
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Road Repair CSV
            </Button>
          </CardContent>
        </Card>

        {/* Drainage Report */}
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="text-base">Drainage Report</CardTitle>
            <CardDescription>Filtered export of blocked drains &amp; waterlogging</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button
              size="sm"
              className="w-full"
              isLoading={busyKey === "drain-pdf"}
              onClick={() =>
                void triggerDownload("drain-pdf", "/reports/complaints.pdf", "infraguard-drainage.pdf", {
                  category: "drainage",
                })
              }
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Drainage PDF
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              isLoading={busyKey === "drain-csv"}
              onClick={() =>
                void triggerDownload("drain-csv", "/reports/complaints.csv", "infraguard-drainage.csv", {
                  category: "drainage",
                })
              }
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Drainage CSV
            </Button>
          </CardContent>
        </Card>

        {/* Worker Performance Report */}
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="text-base">Worker Performance Report</CardTitle>
            <CardDescription>Individual worker assignment &amp; completion PDF</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Select
              aria-label="Select worker for report"
              value={workerId}
              onChange={(e) => setWorkerId(e.target.value)}
              options={
                workers.length > 0
                  ? workers.map((w) => ({ value: String(w.id), label: `${w.full_name} (#${w.id})` }))
                  : [{ value: "", label: "No workers available" }]
              }
            />
            <Button
              size="sm"
              className="w-full"
              disabled={!workerId}
              isLoading={busyKey === "worker-pdf"}
              onClick={() =>
                void triggerDownload(
                  "worker-pdf",
                  `/reports/workers/${workerId}.pdf`,
                  `worker-${workerId}-performance.pdf`,
                )
              }
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Worker PDF
            </Button>
          </CardContent>
        </Card>

        {/* Resolution Report */}
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="text-base">Resolution &amp; Category Reports</CardTitle>
            <CardDescription>Verified resolved complaints &amp; category totals</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button
              size="sm"
              className="w-full"
              isLoading={busyKey === "res-pdf"}
              onClick={() =>
                void triggerDownload("res-pdf", "/reports/complaints.pdf", "infraguard-resolved.pdf", {
                  status: "resolved",
                })
              }
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Resolved Complaints PDF
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              isLoading={busyKey === "cat-pdf"}
              onClick={() =>
                void triggerDownload("cat-pdf", "/reports/categories.pdf", "infraguard-categories.pdf")
              }
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Category Breakdown PDF
            </Button>
          </CardContent>
        </Card>

        {/* Location-Based / Full CSV Export */}
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="text-base">Location-Based &amp; Full CSV</CardTitle>
            <CardDescription>Export all or zone-filtered complaints</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <FieldWrapper id="rep-zone" label="Zone / Area Filter (Optional)">
              <Input
                id="rep-zone"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="e.g., Zone 4"
              />
            </FieldWrapper>
            <Button
              size="sm"
              variant="navy"
              className="w-full"
              isLoading={busyKey === "loc-csv"}
              onClick={() =>
                void triggerDownload(
                  "loc-csv",
                  "/reports/complaints.csv",
                  zone ? `infraguard-${zone.toLowerCase().replace(/\s+/g, "-")}.csv` : "infraguard-all-complaints.csv",
                  zone ? { zone } : undefined,
                )
              }
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
