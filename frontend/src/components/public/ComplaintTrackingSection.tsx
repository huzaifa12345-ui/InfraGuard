import { useState, type FormEvent } from "react";
import { Calendar, CheckCircle2, Clock, MapPin, Search, ShieldCheck } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  StatusBadge,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { trackPublicComplaint, type PublicTrackedComplaint } from "@/services/publicService";

function formatCategory(raw: string): string {
  return raw
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ComplaintTrackingSection({ compact = false }: { compact?: boolean }) {
  const [complaintId, setComplaintId] = useState("");
  const [result, setResult] = useState<PublicTrackedComplaint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = complaintId.trim().toUpperCase();
    if (!trimmed) {
      setError("Please enter a complaint ID (for example, IG-2026-00001).");
      setResult(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const data = await trackPublicComplaint(trimmed);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section id="track-complaint" className={compact ? "" : "mx-auto max-w-6xl px-4 py-14 sm:px-6"}>
      <div className="rounded-xl border border-border bg-card p-6 shadow-civic-md sm:p-8">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Public Complaint Tracking
          </p>
          <h2 className="text-2xl font-bold text-navy sm:text-3xl">
            Your Report. Your Progress. Your Community.
          </h2>
          <p className="text-sm text-muted-foreground">
            Enter your InfraGuard complaint ID to check live status updates and maintenance
            milestones. Citizen personal details are never exposed publicly.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="public-track-input" className="sr-only">
              Complaint ID
            </label>
            <Input
              id="public-track-input"
              value={complaintId}
              onChange={(e) => setComplaintId(e.target.value)}
              placeholder="Enter Complaint ID (e.g., IG-2026-00001)"
              className="h-11 font-mono text-sm uppercase"
            />
          </div>
          <Button type="submit" size="lg" isLoading={isLoading} className="sm:w-auto">
            <Search className="h-4 w-4" aria-hidden="true" />
            Track Status
          </Button>
        </form>

        {error && (
          <div className="mt-5">
            <ErrorState title="Complaint lookup failed" message={error} />
          </div>
        )}

        {result && (
          <Card className="mt-6 border-primary/25 bg-background/60 shadow-civic">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardDescription>Complaint Reference</CardDescription>
                <CardTitle className="mt-0.5 font-mono text-xl text-navy">
                  {result.complaint_code}
                </CardTitle>
              </div>
              <StatusBadge status={result.status} />
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-3 rounded-lg border bg-card p-4 text-sm sm:grid-cols-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-muted-foreground">Issue Category</p>
                    <p className="font-medium text-navy">{formatCategory(result.category)}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-muted-foreground">Submitted On</p>
                    <p className="font-medium text-navy">{formatDate(result.created_at)}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-muted-foreground">Area / Zone</p>
                    <p className="font-medium text-navy">{result.ward_or_zone || "Assigned Zone"}</p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-navy">
                  <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                  Public Status Timeline
                </h3>
                {result.timeline.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No status updates recorded yet.</p>
                ) : (
                  <ol className="space-y-3 border-l-2 border-primary/30 pl-4">
                    {result.timeline.map((step, index) => (
                      <li key={`${step.status}-${index}`} className="relative space-y-1">
                        <span
                          aria-hidden="true"
                          className="absolute -left-[23px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-primary text-white"
                        >
                          <CheckCircle2 className="h-2.5 w-2.5" />
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={step.status} />
                          <span className="text-xs text-muted-foreground">
                            {formatDate(step.created_at)}
                          </span>
                        </div>
                        {step.remarks && (
                          <p className="text-sm text-charcoal">{step.remarks}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}
