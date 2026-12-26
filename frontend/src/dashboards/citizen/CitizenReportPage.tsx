import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  MapPin,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Link } from "react-router-dom";
import civicInfraImg from "@/assets/images/service-civic-infra.jpg";
import drainageImg from "@/assets/images/service-drainage.jpg";
import roadRepairImg from "@/assets/images/service-road-repair.jpg";
import { PageTransition } from "@/components/common/MotionPrimitives";
import { LocationPickerMap } from "@/components/maps";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  FieldWrapper,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  SuccessMessage,
  Textarea,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  checkComplaintDuplicate,
  submitCitizenComplaint,
  type DuplicateCheckResult,
} from "@/services/citizenService";
import { cn } from "@/utils/cn";
import { env } from "@/utils/env";

type CategoryKey = "road_repair" | "drainage" | "other";

const CATEGORY_CARDS: Array<{
  key: CategoryKey;
  title: string;
  image: string;
  description: string;
  issues: Array<{ value: string; label: string }>;
}> = [
  {
    key: "road_repair",
    title: "Road Repair",
    image: roadRepairImg,
    description: "Potholes, cracked pavement, broken asphalt, or damaged road surfaces.",
    issues: [
      { value: "pothole", label: "Pothole" },
      { value: "broken_road", label: "Damaged / Broken Road" },
      { value: "road_crack", label: "Road Cracks" },
      { value: "damaged_surface", label: "Broken Road Surface" },
      { value: "other", label: "Other Road Problem" },
    ],
  },
  {
    key: "drainage",
    title: "Drainage",
    image: drainageImg,
    description: "Blocked storm drains, standing waterlogging, overflowing lines, or broken covers.",
    issues: [
      { value: "blocked_drain", label: "Blocked Drain" },
      { value: "waterlogging", label: "Waterlogging" },
      { value: "overflowing_drain", label: "Overflowing Drainage" },
      { value: "broken_manhole", label: "Broken Drainage Cover / Manhole" },
      { value: "other", label: "Other Drainage Problem" },
    ],
  },
  {
    key: "other",
    title: "Other Infrastructure",
    image: civicInfraImg,
    description: "Additional public street hazards reviewed and routed by administrators.",
    issues: [{ value: "other", label: "Other Infrastructure Problem" }],
  },
];

const STEPS = [
  "1. Category",
  "2. Details",
  "3. Location",
  "4. Photos",
  "5. Review",
];

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_MB = 10;

export function CitizenReportPage() {
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState(1);
  const [category, setCategory] = useState<CategoryKey>("road_repair");
  const [issueType, setIssueType] = useState<string>("pothole");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "critical">("medium");

  const [latitude, setLatitude] = useState<number>(env.defaultMapLat);
  const [longitude, setLongitude] = useState<number>(env.defaultMapLng);
  const [address, setAddress] = useState("");
  const [wardOrZone, setWardOrZone] = useState("");
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);

  const [confirmed, setConfirmed] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] = useState<DuplicateCheckResult | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  const selectedCategoryObj =
    CATEGORY_CARDS.find((c) => c.key === category) ?? CATEGORY_CARDS[0];

  const filePreviews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files],
  );

  useEffect(() => {
    return () => {
      filePreviews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [filePreviews]);

  const handleCategoryPick = (nextCat: CategoryKey) => {
    setCategory(nextCat);
    const catMeta = CATEGORY_CARDS.find((c) => c.key === nextCat);
    if (catMeta && catMeta.issues.length > 0) {
      setIssueType(catMeta.issues[0].value);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus(
        "Your browser does not support GPS. Click anywhere on the map or enter the address manually below.",
      );
      return;
    }
    setGpsLoading(true);
    setGpsStatus("Requesting location permission...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setGpsStatus("Location captured! You can drag the pin on the map to fine-tune it.");
        setGpsLoading(false);
      },
      () => {
        setGpsStatus(
          "Location permission was denied or unavailable. No problem — simply click on the map to place a pin or type the street address below.",
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleFilesAdded = (incoming: FileList | null) => {
    if (!incoming) return;
    const accepted: File[] = [];
    for (const f of Array.from(incoming)) {
      if (!ALLOWED_MIME.has(f.type)) {
        setFileError(`"${f.name}" is not a supported format. Please use JPG, PNG, or WEBP.`);
        continue;
      }
      if (f.size > MAX_IMAGE_MB * 1024 * 1024) {
        setFileError(`"${f.name}" exceeds the ${MAX_IMAGE_MB} MB limit.`);
        continue;
      }
      accepted.push(f);
    }
    if (accepted.length > 0) {
      setFileError(null);
      setFiles((prev) => [...prev, ...accepted].slice(0, 5));
    }
  };

  const validateCurrentStep = (): boolean => {
    setStepError(null);
    if (step === 2) {
      if (title.trim().length < 5) {
        setStepError("Please enter a short issue title (at least 5 characters).");
        return false;
      }
      if (description.trim().length < 10) {
        setStepError("Please describe the problem in at least 10 characters.");
        return false;
      }
    }
    if (step === 3) {
      if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
        setStepError("Please select a valid location on the map.");
        return false;
      }
    }
    return true;
  };

  const goNext = () => {
    if (!validateCurrentStep()) return;
    setStep((s) => Math.min(5, s + 1));
  };

  const handleFinalSubmit = async () => {
    if (!confirmed) {
      setStepError("Please confirm that the report details are accurate before submitting.");
      return;
    }

    setStepError(null);
    setDuplicateMatch(null);
    setNetworkError(null);
    setIsSubmitting(true);
    setUploadPercent(10);

    const payload = {
      title: title.trim(),
      description: description.trim(),
      category,
      issue_type: issueType,
      priority,
      latitude,
      longitude,
      address: address.trim() || undefined,
      ward_or_zone: wardOrZone.trim() || undefined,
    };

    try {
      // 1. Pre-submission backend duplicate decision
      const dupResult = await checkComplaintDuplicate(payload);
      if (dupResult.is_duplicate) {
        setDuplicateMatch(dupResult);
        setIsSubmitting(false);
        setUploadPercent(0);
        return;
      }

      // 2. Submit real complaint + images to Flask backend
      const created = await submitCitizenComplaint(payload, files, (pct) => setUploadPercent(pct));
      setCreatedCode(created.complaint_code);
      pushToast({
        title: `Complaint ${created.complaint_code} submitted`,
        description: "Your report is now pending administrator review.",
        tone: "success",
      });
    } catch (err) {
      setNetworkError(extractApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdCode) {
    return (
      <PageTransition className="mx-auto max-w-2xl space-y-6">
        <Card className="shadow-civic-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-teal-soft text-primary">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <CardTitle className="text-2xl">Complaint Submitted Successfully</CardTitle>
            <CardDescription>
              Save your unique tracking reference below to follow every maintenance update.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 text-center">
            <div className="rounded-lg border border-primary/30 bg-teal-soft/50 px-6 py-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Complaint Reference ID
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-navy">{createdCode}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button asChild>
                <Link to={`/citizen/complaints/${createdCode}`}>View Complaint Details</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/citizen/complaints">Go to My Complaints</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Report an Infrastructure Issue"
        description="Follow five quick steps to report road damage or drainage problems."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Citizen", to: "/citizen" },
          { label: "Report Issue" },
        ]}
      />

      {/* Step Progress Header */}
      <div className="space-y-3 rounded-lg border bg-card p-4 shadow-civic">
        <ProgressBar value={step * 20} label={`Step ${step} of 5 — ${STEPS[step - 1]}`} />
        <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            const active = num === step;
            const done = num < step;
            return (
              <div
                key={label}
                className={cn(
                  "rounded px-1 py-1 font-medium",
                  active
                    ? "bg-teal-soft text-primary"
                    : done
                      ? "text-navy"
                      : "text-muted-foreground",
                )}
              >
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{num}</span>
              </div>
            );
          })}
        </div>
      </div>

      {stepError && <ErrorState title="Please check this step" message={stepError} />}

      {/* Step 1: Select Category */}
      {step === 1 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Step 1: Select Issue Category</CardTitle>
            <CardDescription>
              Pick the category and specific issue type that best matches what you see.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3">
              {CATEGORY_CARDS.map((card) => {
                const selected = card.key === category;
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => handleCategoryPick(card.key)}
                    aria-pressed={selected}
                    className={cn(
                      "overflow-hidden rounded-lg border text-left transition-all",
                      selected
                        ? "border-primary ring-2 ring-primary/30 shadow-civic-md"
                        : "border-border hover:border-primary/50",
                    )}
                  >
                    <img
                      src={card.image}
                      alt={card.title}
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <div className="p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-navy">{card.title}</span>
                        {selected && <Badge variant="success">Selected</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{card.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-navy">
                Select specific issue under {selectedCategoryObj.title}:
              </p>
              <div className="flex flex-wrap gap-2">
                {selectedCategoryObj.issues.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setIssueType(item.value)}
                    aria-pressed={issueType === item.value}
                    className={cn(
                      "rounded-md border px-3.5 py-2 text-sm font-medium transition-colors",
                      issueType === item.value
                        ? "border-primary bg-primary text-white"
                        : "border-input bg-card text-charcoal hover:bg-muted/60",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Describe Issue */}
      {step === 2 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Step 2: Describe the Issue</CardTitle>
            <CardDescription>
              Use simple, clear words so maintenance crews know what tools and materials to bring.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <FieldWrapper
              id="report-title"
              label="Short Issue Title"
              required
              helperText={`Example: "Deep pothole near Main Market bus stop" (${title.length}/200 characters)`}
            >
              <Input
                id="report-title"
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Blocked storm drain causing standing water"
              />
            </FieldWrapper>

            <FieldWrapper
              id="report-description"
              label="Detailed Description"
              required
              helperText={`Mention size, safety hazards, or nearby landmarks (${description.length}/4000 characters, min 10).`}
            >
              <Textarea
                id="report-description"
                rows={5}
                maxLength={4000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe how severe the issue is and whether it blocks traffic or pedestrian walkways..."
              />
            </FieldWrapper>

            <FieldWrapper
              id="report-priority"
              label="Urgency Level"
              helperText="Administrators may adjust priority during review."
            >
              <Select
                id="report-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as typeof priority)}
                options={[
                  { value: "low", label: "Low — Minor wear, no immediate hazard" },
                  { value: "medium", label: "Medium — Noticeable damage or slow drainage" },
                  { value: "high", label: "High — Traffic disruption or safety risk" },
                  { value: "critical", label: "Critical — Severe road collapse or flooding" },
                ]}
              />
            </FieldWrapper>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Select Location */}
      {step === 3 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Step 3: Select Location</CardTitle>
            <CardDescription>
              Use GPS, click or drag the pin on the OpenStreetMap, or enter the address manually.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={handleUseCurrentLocation}
                isLoading={gpsLoading}
              >
                <Crosshair className="h-4 w-4" aria-hidden="true" />
                Use My Current Location
              </Button>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {latitude.toFixed(6)}, {longitude.toFixed(6)}
              </span>
            </div>

            {gpsStatus && (
              <p className="rounded-md border bg-background px-3.5 py-2.5 text-xs text-charcoal">
                {gpsStatus}
              </p>
            )}

            <LocationPickerMap
              latitude={latitude}
              longitude={longitude}
              onChange={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
            />
            <p className="text-xs text-muted-foreground">
              Tip: Click anywhere on the map or drag the teal marker to pinpoint the exact spot.
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              <FieldWrapper id="report-address" label="Street Address or Nearest Landmark">
                <Input
                  id="report-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g., Main Boulevard opposite City Park"
                />
              </FieldWrapper>
              <FieldWrapper id="report-zone" label="Area / Sector / Ward (Optional)">
                <Input
                  id="report-zone"
                  value={wardOrZone}
                  onChange={(e) => setWardOrZone(e.target.value)}
                  placeholder="e.g., Sector C / Zone 4"
                />
              </FieldWrapper>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 4: Upload Images */}
      {step === 4 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Step 4: Upload Photographs</CardTitle>
            <CardDescription>
              Clear daytime photos showing the pothole, road damage, or blocked drain help crews
              verify and resolve the issue faster. (Up to 5 images; JPG, PNG, or WEBP, max 10 MB each.)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilesAdded(e.dataTransfer.files);
              }}
              className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-input bg-background/60 px-6 py-8 text-center transition-colors hover:border-primary"
            >
              <UploadCloud className="mb-2 h-8 w-8 text-primary" aria-hidden="true" />
              <p className="text-sm font-semibold text-navy">
                Drag and drop site photos here, or click to browse
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                JPG, PNG, or WEBP &middot; Max 10 MB per photo
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => handleFilesAdded(e.target.files)}
              />
            </div>

            {fileError && <ErrorState title="Image validation error" message={fileError} />}

            {filePreviews.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filePreviews.map((item, idx) => (
                  <div key={`${item.file.name}-${idx}`} className="overflow-hidden rounded-lg border bg-card">
                    <img
                      src={item.url}
                      alt={item.file.name}
                      className="h-36 w-full object-cover"
                    />
                    <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span className="truncate font-medium text-navy">{item.file.name}</span>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${item.file.name}`}
                        className="rounded p-1 text-muted-foreground hover:bg-danger-soft hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 5: Review & Submit */}
      {step === 5 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Step 5: Review &amp; Submit</CardTitle>
            <CardDescription>
              Check your report summary below. Before saving, InfraGuard checks if an identical
              open report already exists at this location.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {duplicateMatch && (
              <div
                role="alert"
                className="space-y-3 rounded-lg border border-amber-civic/50 bg-amber-soft p-4"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-dark" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-navy">
                      Duplicate Report Detected — Submission Prevented
                    </h3>
                    <p className="text-sm text-charcoal">
                      {duplicateMatch.reason || duplicateMatch.message}
                    </p>
                    {duplicateMatch.matched_complaint_code && (
                      <p className="text-xs text-muted-foreground">
                        Existing Complaint ID:{" "}
                        <span className="font-mono font-semibold text-navy">
                          {duplicateMatch.matched_complaint_code}
                        </span>
                        {duplicateMatch.geo_distance_meters !== null && (
                          <> &middot; ~{duplicateMatch.geo_distance_meters.toFixed(0)} m away</>
                        )}
                        {duplicateMatch.similarity_percent !== undefined && (
                          <> &middot; {duplicateMatch.similarity_percent.toFixed(0)}% similar</>
                        )}
                      </p>
                    )}
                  </div>
                </div>
                {duplicateMatch.matched_complaint_code && (
                  <Button variant="outline" size="sm" asChild>
                    <Link to={`/track`}>Track Existing Complaint ({duplicateMatch.matched_complaint_code})</Link>
                  </Button>
                )}
              </div>
            )}

            {networkError && (
              <ErrorState title="Could not submit complaint" message={networkError} />
            )}

            <dl className="grid gap-4 rounded-lg border bg-background/60 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Category &amp; Issue Type</dt>
                <dd className="font-semibold text-navy">
                  {selectedCategoryObj.title} ({issueType.replace(/_/g, " ")})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Urgency</dt>
                <dd className="font-semibold capitalize text-navy">{priority}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Title</dt>
                <dd className="font-semibold text-navy">{title}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Description</dt>
                <dd className="text-charcoal">{description}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Location</dt>
                <dd className="text-charcoal">
                  {address || "Pinned on map"} {wardOrZone ? `(${wardOrZone})` : ""} &middot;{" "}
                  <span className="font-mono text-xs">
                    {latitude.toFixed(6)}, {longitude.toFixed(6)}
                  </span>
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Attached Photos</dt>
                <dd className="text-charcoal">
                  {files.length > 0 ? `${files.length} photograph(s) ready to upload` : "No photos attached"}
                </dd>
              </div>
            </dl>

            {isSubmitting && uploadPercent > 0 && (
              <ProgressBar value={uploadPercent} label="Uploading report & images..." />
            )}

            <label className="flex cursor-pointer items-start gap-2.5 rounded-md border bg-card p-3.5 text-sm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-input accent-primary"
              />
              <span className="text-charcoal">
                I confirm this report accurately describes a real road or drainage issue at the
                selected location.
              </span>
            </label>

            {confirmed && !duplicateMatch && (
              <SuccessMessage
                title="Ready to submit"
                description="Click 'Submit Complaint' below to run duplicate verification and generate your complaint ID."
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* Wizard Navigation Bar */}
      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={step === 1 || isSubmitting}
          onClick={() => {
            setStepError(null);
            setStep((s) => Math.max(1, s - 1));
          }}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </Button>

        {step < 5 ? (
          <Button type="button" onClick={goNext}>
            Continue
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            type="button"
            size="lg"
            isLoading={isSubmitting}
            onClick={() => void handleFinalSubmit()}
          >
            Submit Complaint
          </Button>
        )}
      </div>
    </PageTransition>
  );
}
