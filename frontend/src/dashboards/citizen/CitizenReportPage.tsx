import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Link } from "react-router-dom";
import civicInfraImg from "@/assets/images/service-civic-infra.jpg";
import drainageImg from "@/assets/images/service-drainage.jpg";
import roadRepairImg from "@/assets/images/service-road-repair.jpg";
import { CameraCaptureModal } from "@/components/common/CameraCaptureModal";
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
  analyzePhotoForComplaint,
  checkComplaintDuplicate,
  submitCitizenComplaint,
  type DuplicateCheckResult,
  type PhotoAnalysisSuggestion,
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
  "1. Photo & AI",
  "2. Category",
  "3. Details",
  "4. Location",
  "5. Review",
];

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_MB = 10;

export function CitizenReportPage() {
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState(1);

  // Step 1: Photos & AI Analysis
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<PhotoAnalysisSuggestion | null>(null);
  const [variantCounter, setVariantCounter] = useState(0);

  // Step 2 & 3: Category & Details (auto-filled by AI, editable by user)
  const [category, setCategory] = useState<CategoryKey>("road_repair");
  const [issueType, setIssueType] = useState<string>("pothole");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "critical">("medium");

  // Step 4: Location
  const [latitude, setLatitude] = useState<number>(env.defaultMapLat);
  const [longitude, setLongitude] = useState<number>(env.defaultMapLng);
  const [address, setAddress] = useState("");
  const [wardOrZone, setWardOrZone] = useState("");
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  // Step 5: Review & Submit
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

  const runAiPhotoAnalysis = async (
    imageFile: File,
    opts?: { preserveCategory?: boolean; nextVariant?: number },
  ) => {
    setAnalyzingPhoto(true);
    try {
      const suggestion = await analyzePhotoForComplaint(imageFile, {
        category: opts?.preserveCategory ? category : undefined,
        issue_type: opts?.preserveCategory ? issueType : undefined,
        variant: opts?.nextVariant,
      });
      setAiSuggestion(suggestion);
      if (!opts?.preserveCategory) {
        setCategory(suggestion.category);
        setIssueType(suggestion.issue_type);
        setPriority(suggestion.priority);
      }
      setTitle(suggestion.title);
      setDescription(suggestion.description);
      pushToast({
        title: "AI Auto-Filled Details",
        description: `Detected ${suggestion.category.replace(/_/g, " ")} (${suggestion.issue_type.replace(/_/g, " ")}). You can edit any field freely.`,
        tone: "success",
      });
    } catch (err) {
      pushToast({
        title: "Photo uploaded (manual details mode)",
        description: extractApiErrorMessage(err),
        tone: "info",
      });
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const acceptFiles = (incoming: File[]) => {
    const accepted: File[] = [];
    for (const f of incoming) {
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
      const hadNoFiles = files.length === 0;
      setFiles((prev) => [...prev, ...accepted].slice(0, 5));
      if (hadNoFiles) {
        void runAiPhotoAnalysis(accepted[0]);
      }
    }
  };

  const handleFilesAdded = (incoming: FileList | null) => {
    if (!incoming) return;
    acceptFiles(Array.from(incoming));
  };

  const handleCameraCapture = (capturedFile: File) => {
    acceptFiles([capturedFile]);
  };

  const handleRegenerateSuggestion = () => {
    if (files.length === 0) return;
    const nextVar = variantCounter + 1;
    setVariantCounter(nextVar);
    void runAiPhotoAnalysis(files[0], { preserveCategory: step >= 2, nextVariant: nextVar });
  };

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
          "Location permission was denied or unavailable. Click on the map to place a pin or type the street address below.",
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const validateCurrentStep = (): boolean => {
    setStepError(null);
    if (step === 3) {
      if (title.trim().length < 5) {
        setStepError("Please enter an issue title of at least 5 characters (or click Regenerate from Photo).");
        return false;
      }
      if (description.trim().length < 10) {
        setStepError("Please describe the problem in at least 10 characters.");
        return false;
      }
    }
    if (step === 4) {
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

  const goBack = () => {
    setStepError(null);
    setStep((s) => Math.max(1, s - 1));
  };

  const handleSubmit = async () => {
    setDuplicateMatch(null);
    setNetworkError(null);
    setStepError(null);

    if (!confirmed) {
      setStepError("Please confirm that the complaint details are accurate before submitting.");
      return;
    }

    setIsSubmitting(true);
    setUploadPercent(10);

    try {
      const dupCheck = await checkComplaintDuplicate({
        title: title.trim(),
        description: description.trim(),
        category,
        issue_type: issueType,
        priority,
        latitude,
        longitude,
        address: address.trim() || undefined,
        ward_or_zone: wardOrZone.trim() || undefined,
      });

      if (dupCheck.is_duplicate) {
        setDuplicateMatch(dupCheck);
        setIsSubmitting(false);
        setUploadPercent(0);
        return;
      }

      setUploadPercent(30);
      const created = await submitCitizenComplaint(
        {
          title: title.trim(),
          description: description.trim(),
          category,
          issue_type: issueType,
          priority,
          latitude,
          longitude,
          address: address.trim() || undefined,
          ward_or_zone: wardOrZone.trim() || undefined,
        },
        files,
        (pct) => setUploadPercent(Math.max(30, pct)),
      );

      setUploadPercent(100);
      setCreatedCode(created.complaint_code);
      pushToast({
        title: "Complaint Submitted",
        description: `Tracking ID ${created.complaint_code} has been created.`,
        tone: "success",
      });
    } catch (err: unknown) {
      const maybeAxios = err as {
        response?: { status?: number; data?: { error?: { details?: Record<string, unknown> } } };
      };
      if (maybeAxios?.response?.status === 409) {
        const details = maybeAxios.response.data?.error?.details;
        setDuplicateMatch({
          is_duplicate: true,
          matched_complaint_code: String(details?.existing_complaint_code ?? ""),
          matched_status: (details?.existing_status as DuplicateCheckResult["matched_status"]) ?? null,
          matched_category: String(details?.existing_category ?? category),
          combined_score: Number(details?.similarity_score ?? 0),
          geo_distance_meters:
            details?.geo_distance_meters !== undefined ? Number(details.geo_distance_meters) : null,
          message: extractApiErrorMessage(err),
        });
      } else {
        setNetworkError(extractApiErrorMessage(err));
      }
      setUploadPercent(0);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdCode) {
    return (
      <PageTransition className="mx-auto max-w-2xl space-y-6">
        <SuccessMessage
          title="Complaint Registered Successfully"
          description="Your report has been saved to InfraGuard's centralized database and queued for administrator review."
        />
        <Card className="shadow-civic-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-teal-soft text-primary">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <CardTitle>Your Unique Complaint ID</CardTitle>
            <CardDescription>Save this ID to track repair progress anytime.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 text-center">
            <div className="mx-auto inline-block rounded-lg border-2 border-primary/30 bg-teal-soft/50 px-6 py-3 font-mono text-2xl font-bold tracking-wider text-navy">
              {createdCode}
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button asChild>
                <Link to={`/citizen/complaints/${createdCode}`}>View Complaint Details</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to={`/track/${createdCode}`}>Open Public Tracking</Link>
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setCreatedCode(null);
                  setStep(1);
                  setTitle("");
                  setDescription("");
                  setAddress("");
                  setFiles([]);
                  setAiSuggestion(null);
                  setConfirmed(false);
                  setUploadPercent(0);
                }}
              >
                Report Another Issue
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageTransition>
    );
  }

  return (
    <PageTransition className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Report an Infrastructure Issue"
        description="Start by snapping or uploading a photo — InfraGuard AI will automatically suggest the category, title, and description for you."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Citizen", to: "/citizen" },
          { label: "Report an Issue" },
        ]}
      />

      {/* Stepper Indicator */}
      <nav aria-label="Reporting steps" className="grid grid-cols-5 gap-2">
        {STEPS.map((label, idx) => {
          const stepNum = idx + 1;
          const active = stepNum === step;
          const completed = stepNum < step;
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (stepNum < step) setStep(stepNum);
              }}
              className={cn(
                "rounded-lg border px-2 py-2.5 text-center text-xs font-semibold transition-colors",
                active
                  ? "border-primary bg-primary text-white shadow-civic"
                  : completed
                    ? "border-primary/30 bg-teal-soft text-primary hover:bg-teal-soft/80"
                    : "border-border bg-card text-muted-foreground",
              )}
            >
              {label}
            </button>
          );
        })}
      </nav>

      {stepError && <ErrorState title="Please check this step" message={stepError} />}

      {/* STEP 1: PHOTO UPLOAD & CAMERA CAPTURE FIRST (WITH AI AUTO-FILL) */}
      {step === 1 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-primary" aria-hidden="true" />
              Step 1: Capture or Upload Issue Photograph
            </CardTitle>
            <CardDescription>
              Take a live photo with your camera or upload an image first. InfraGuard AI will inspect
              the image and automatically suggest the category, title, and description (which you can
              edit anytime).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Hidden file inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={(e) => handleFilesAdded(e.target.files)}
            />
            <input
              ref={mobileCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFilesAdded(e.target.files)}
            />

            {/* Primary Camera + Upload Actions */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCameraModalOpen(true)}
                className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-primary/40 bg-teal-soft/40 p-6 text-center transition-all hover:border-primary hover:bg-teal-soft/70"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white shadow-civic">
                  <Camera className="h-6 w-6" aria-hidden="true" />
                </div>
                <span className="text-sm font-bold text-navy">Capture Photo with Camera</span>
                <span className="text-xs text-muted-foreground">
                  Use your webcam or phone camera live
                </span>
              </button>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFilesAdded(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-background p-6 text-center transition-colors hover:border-primary/60 hover:bg-teal-soft/20"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-navy">
                  <UploadCloud className="h-6 w-6" aria-hidden="true" />
                </div>
                <span className="text-sm font-bold text-navy">Upload from Device</span>
                <span className="text-xs text-muted-foreground">
                  Drag &amp; drop or browse JPG, PNG, WEBP (max {MAX_IMAGE_MB} MB)
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Tip: On phones, you can also open the native rear camera directly:</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => mobileCameraInputRef.current?.click()}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Native Mobile Camera
              </Button>
            </div>

            {fileError && <ErrorState title="Image validation notice" message={fileError} />}

            {/* Analyzing Indicator */}
            {analyzingPhoto && (
              <div className="flex items-center gap-3 rounded-lg border border-primary/30 bg-teal-soft/50 p-3.5 text-sm text-navy">
                <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                <span>Analyzing photograph and generating category, title &amp; description...</span>
              </div>
            )}

            {/* AI Auto-Fill Preview Card */}
            {aiSuggestion && !analyzingPhoto && (
              <div className="space-y-2.5 rounded-xl border border-primary/35 bg-teal-soft/45 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      AI Photo Suggestion Ready ({Math.round(aiSuggestion.confidence * 100)}% confidence)
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleRegenerateSuggestion}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Regenerate Suggestion
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="navy" className="capitalize">
                    Category: {category.replace(/_/g, " ")}
                  </Badge>
                  <Badge variant="secondary" className="capitalize">
                    Issue: {issueType.replace(/_/g, " ")}
                  </Badge>
                  <Badge variant="warning" className="capitalize">
                    Suggested Priority: {priority}
                  </Badge>
                </div>
                <p className="text-sm font-semibold text-navy">{title}</p>
                <p className="text-xs leading-relaxed text-charcoal">{description}</p>
                <p className="text-[11px] text-muted-foreground">
                  {aiSuggestion.note}
                </p>
              </div>
            )}

            {/* Uploaded Image Previews */}
            {filePreviews.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-3">
                {filePreviews.map((item, idx) => (
                  <div
                    key={item.url}
                    className="relative overflow-hidden rounded-lg border border-border bg-background"
                  >
                    <img
                      src={item.url}
                      alt={item.file.name}
                      className="h-36 w-full object-cover"
                    />
                    <div className="flex items-center justify-between gap-2 p-2 text-xs">
                      <span className="truncate font-medium text-navy">{item.file.name}</span>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${item.file.name}`}
                        className="rounded p-1 text-destructive hover:bg-danger-soft"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STEP 2: CATEGORY & ISSUE TYPE (PRE-FILLED BY AI, EDITABLE) */}
      {step === 2 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Step 2: Confirm or Change Issue Category</CardTitle>
            <CardDescription>
              {aiSuggestion
                ? "Pre-selected from your photo — tap any category below if you want to adjust it."
                : "Choose the category that best matches the problem."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3">
              {CATEGORY_CARDS.map((card) => {
                const selected = category === card.key;
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => handleCategoryPick(card.key)}
                    className={cn(
                      "overflow-hidden rounded-xl border-2 text-left transition-all",
                      selected
                        ? "border-primary bg-teal-soft/40 shadow-civic-md"
                        : "border-border bg-card hover:border-primary/40",
                    )}
                  >
                    <img
                      src={card.image}
                      alt={card.title}
                      className="h-32 w-full object-cover"
                      loading="lazy"
                    />
                    <div className="space-y-1 p-3.5">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-navy">{card.title}</h3>
                        {selected && <Badge variant="success">Selected</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">{card.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <FieldWrapper
              id="issue-type"
              label="Specific Issue Type"
              helperText="Select the exact problem so maintenance crews bring the right tools."
              required
            >
              <Select
                id="issue-type"
                value={issueType}
                onChange={(e) => setIssueType(e.target.value)}
                options={selectedCategoryObj.issues}
              />
            </FieldWrapper>
          </CardContent>
        </Card>
      )}

      {/* STEP 3: TITLE & DESCRIPTION (PRE-FILLED BY AI, FREELY EDITABLE) */}
      {step === 3 && (
        <Card className="shadow-civic">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>Step 3: Review or Customize Title &amp; Description</CardTitle>
                <CardDescription>
                  Edit the AI-generated title and description below, or write your own custom details.
                </CardDescription>
              </div>
              {files.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={analyzingPhoto}
                  onClick={handleRegenerateSuggestion}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Regenerate from Photo
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <FieldWrapper
              id="complaint-title"
              label="Issue Title"
              helperText={`${title.length}/200 characters (minimum 5)`}
              required
            >
              <Input
                id="complaint-title"
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Deep pothole near Main Boulevard bus stop"
              />
            </FieldWrapper>

            <FieldWrapper
              id="complaint-description"
              label="Detailed Description"
              helperText={`${description.length}/4000 characters — describe size, hazard level, or nearby landmarks`}
              required
            >
              <Textarea
                id="complaint-description"
                rows={5}
                maxLength={4000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the problem clearly so workers can locate and repair it quickly."
              />
            </FieldWrapper>

            <FieldWrapper
              id="complaint-priority"
              label="Perceived Urgency"
              helperText="Administrators may adjust priority after review."
            >
              <Select
                id="complaint-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as typeof priority)}
                options={[
                  { value: "low", label: "Low — Minor inconvenience" },
                  { value: "medium", label: "Medium — Standard repair needed" },
                  { value: "high", label: "High — Significant traffic or water hazard" },
                  { value: "critical", label: "Critical — Immediate public safety risk" },
                ]}
              />
            </FieldWrapper>
          </CardContent>
        </Card>
      )}

      {/* STEP 4: LOCATION */}
      {step === 4 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Step 4: Pinpoint the Location</CardTitle>
            <CardDescription>
              Use your GPS location, click/drag the map pin, or type the street address manually.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={handleUseCurrentLocation}
                isLoading={gpsLoading}
              >
                <Crosshair className="h-4 w-4" aria-hidden="true" />
                Use My Current Location (GPS)
              </Button>
              <span className="text-xs text-muted-foreground">
                Coordinates: <strong className="font-mono text-navy">{latitude}, {longitude}</strong>
              </span>
            </div>

            {gpsStatus && (
              <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-charcoal">
                {gpsStatus}
              </div>
            )}

            <LocationPickerMap
              latitude={latitude}
              longitude={longitude}
              onChange={(lat, lng) => {
                setLatitude(Number(lat.toFixed(6)));
                setLongitude(Number(lng.toFixed(6)));
              }}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FieldWrapper
                id="complaint-address"
                label="Street Address / Landmark"
                helperText="Optional if map pin is exact"
              >
                <Input
                  id="complaint-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g., Main Market Road near Gate 2"
                />
              </FieldWrapper>
              <FieldWrapper id="complaint-ward" label="Sector / Ward / Zone (Optional)">
                <Input
                  id="complaint-ward"
                  value={wardOrZone}
                  onChange={(e) => setWardOrZone(e.target.value)}
                  placeholder="e.g., Zone 4 / Block B"
                />
              </FieldWrapper>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 5: REVIEW & SUBMIT */}
      {step === 5 && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Step 5: Review &amp; Submit Complaint</CardTitle>
            <CardDescription>
              Verify your details below. InfraGuard automatically checks for existing duplicate
              complaints before submitting.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {duplicateMatch && duplicateMatch.is_duplicate && (
              <div
                role="alert"
                className="space-y-3 rounded-xl border-2 border-amber-500/60 bg-amber-50 p-4 text-sm"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="font-bold text-navy">Similar Issue Already Reported</h3>
                    <p className="text-xs text-charcoal">
                      {duplicateMatch.message ||
                        "A matching complaint already exists within 100 m. No duplicate record was created."}
                    </p>
                    {duplicateMatch.matched_complaint_code && (
                      <div className="pt-1">
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/track/${duplicateMatch.matched_complaint_code}`}>
                            Track Existing Report ({duplicateMatch.matched_complaint_code})
                          </Link>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {networkError && <ErrorState title="Submission error" message={networkError} />}

            <dl className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Category &amp; Issue</dt>
                <dd className="font-semibold capitalize text-navy">
                  {category.replace(/_/g, " ")} &middot; {issueType.replace(/_/g, " ")}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Urgency</dt>
                <dd className="font-semibold capitalize text-navy">{priority}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-muted-foreground">Title</dt>
                <dd className="font-semibold text-navy">{title}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-muted-foreground">Description</dt>
                <dd className="text-charcoal">{description}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-muted-foreground">Location</dt>
                <dd className="flex items-center gap-1.5 text-navy">
                  <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {address || "Map Pin Selected"}{" "}
                  <span className="font-mono text-xs text-muted-foreground">
                    ({latitude}, {longitude})
                  </span>
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-muted-foreground">
                  Attached Photographs ({files.length})
                </dt>
                <dd className="mt-2 flex flex-wrap gap-2">
                  {filePreviews.length === 0 ? (
                    <span className="text-xs text-muted-foreground">No photographs attached</span>
                  ) : (
                    filePreviews.map((p) => (
                      <img
                        key={p.url}
                        src={p.url}
                        alt={p.file.name}
                        className="h-16 w-20 rounded border object-cover"
                      />
                    ))
                  )}
                </dd>
              </div>
            </dl>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-xs text-charcoal">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
              />
              <span>
                I confirm that the reported location, description, and photographs accurately
                represent a real public infrastructure issue.
              </span>
            </label>

            {isSubmitting && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-primary">
                  Checking duplicates &amp; uploading report ({uploadPercent}%)...
                </p>
                <ProgressBar value={uploadPercent} />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="outline" onClick={goBack} disabled={step === 1 || isSubmitting}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </Button>

        {step < 5 ? (
          <Button type="button" onClick={goNext} disabled={analyzingPhoto}>
            {step === 1 && files.length === 0 ? "Skip Photo & Continue" : "Continue"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button type="button" onClick={() => void handleSubmit()} isLoading={isSubmitting}>
            Submit Complaint
          </Button>
        )}
      </div>

      {/* Live Camera Capture Modal */}
      <CameraCaptureModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={handleCameraCapture}
        title="Capture Road or Drainage Issue"
      />
    </PageTransition>
  );
}
