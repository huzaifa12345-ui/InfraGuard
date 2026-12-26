import { useEffect, useState } from "react";
import { ArrowLeft, Calendar, CheckCircle2, Clock, Download, MapPin } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { AuthorizedImage } from "@/components/common/AuthorizedImage";
import { PageTransition } from "@/components/common/MotionPrimitives";
import { LocationPickerMap } from "@/components/maps";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  downloadComplaintPdf,
  fetchComplaintDetail,
  type CitizenComplaintDetail,
} from "@/services/citizenService";

export function CitizenComplaintDetailPage() {
  const { complaintCode = "" } = useParams();
  const { pushToast } = useToast();

  const [detail, setDetail] = useState<CitizenComplaintDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const loadDetail = async () => {
    if (!complaintCode) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchComplaintDetail(complaintCode);
      setDetail(data);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
  }, [complaintCode]);

  const handleDownloadPdf = async () => {
    if (!detail) return;
    setDownloadingPdf(true);
    try {
      await downloadComplaintPdf(detail.complaint_code);
      pushToast({
        title: "PDF Report Downloaded",
        description: `${detail.complaint_code}.pdf saved.`,
        tone: "success",
      });
    } catch (err) {
      pushToast({
        title: "PDF Download Failed",
        description: extractApiErrorMessage(err),
        tone: "error",
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/citizen/complaints">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to My Complaints
          </Link>
        </Button>
        <ErrorState
          title="Could not load complaint"
          message={error ?? "Complaint not found."}
          onRetry={() => void loadDetail()}
        />
      </div>
    );
  }

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title={detail.complaint_code}
        description={detail.title}
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Citizen", to: "/citizen" },
          { label: "My Complaints", to: "/citizen/complaints" },
          { label: detail.complaint_code },
        ]}
        actions={
          <>
            <StatusBadge status={detail.status} />
            <Button
              variant="outline"
              size="sm"
              isLoading={downloadingPdf}
              onClick={() => void handleDownloadPdf()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download PDF
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Info + Original Photos + Approved Repair Evidence */}
        <div className="space-y-6 lg:col-span-7">
          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle>Complaint Details</CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Submitted: {detail.created_at ? new Date(detail.created_at).toLocaleString() : "—"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {detail.address || detail.ward_or_zone || "Pinned on map"}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid gap-3 rounded-md bg-background p-3.5 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">Category</p>
                  <p className="font-medium capitalize text-navy">
                    {detail.category.replace(/_/g, " ")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Issue Type</p>
                  <p className="font-medium capitalize text-navy">
                    {detail.issue_type.replace(/_/g, " ")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Priority</p>
                  <p className="font-medium capitalize text-navy">{detail.priority}</p>
                </div>
              </div>

              <div>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Description
                </h3>
                <p className="leading-relaxed text-charcoal">{detail.description}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle>Submitted Photographs</CardTitle>
              <CardDescription>Stored securely and visible only to authorized reviewers</CardDescription>
            </CardHeader>
            <CardContent>
              {detail.images.length === 0 ? (
                <p className="text-sm text-muted-foreground">No photographs attached to this report.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {detail.images.map((img) => (
                    <AuthorizedImage
                      key={img.id}
                      downloadUrl={img.download_url}
                      alt={img.caption || img.original_filename || "Reported issue"}
                      className="h-44 w-full border"
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {detail.repair_evidence.length > 0 && (
            <Card className="border-primary/30 shadow-civic">
              <CardHeader>
                <CardTitle>Verified Repair Evidence</CardTitle>
                <CardDescription>
                  Approved completion photographs confirming maintenance work
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {detail.repair_evidence.map((ev) => (
                    <div key={ev.id} className="space-y-2 rounded-lg border bg-background p-2.5">
                      <AuthorizedImage
                        downloadUrl={ev.download_url}
                        alt="Verified completion evidence"
                        className="h-44 w-full"
                      />
                      {ev.notes && <p className="text-xs text-charcoal">{ev.notes}</p>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Map + Status Timeline */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle>Reported Location</CardTitle>
              <CardDescription className="font-mono text-xs">
                {detail.latitude.toFixed(6)}, {detail.longitude.toFixed(6)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LocationPickerMap
                latitude={detail.latitude}
                longitude={detail.longitude}
                readOnly
                heightClass="h-60"
              />
            </CardContent>
          </Card>

          <Card className="shadow-civic">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                Status Timeline
              </CardTitle>
              <CardDescription>Every verified step in the repair process</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="space-y-4 border-l-2 border-primary/30 pl-4">
                {detail.status_history.map((entry) => (
                  <li key={entry.id} className="relative space-y-1">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[23px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-primary text-white"
                    >
                      <CheckCircle2 className="h-2.5 w-2.5" />
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={entry.new_status} />
                      <span className="text-xs text-muted-foreground">
                        {entry.created_at ? new Date(entry.created_at).toLocaleString() : ""}
                      </span>
                    </div>
                    {entry.remarks && <p className="text-xs text-charcoal">{entry.remarks}</p>}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageTransition>
  );
}
