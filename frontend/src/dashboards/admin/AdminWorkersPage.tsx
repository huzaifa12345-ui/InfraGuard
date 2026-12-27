import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, Plus, Power, ShieldCheck, Sparkles, UserCog } from "lucide-react";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmationDialog,
  DataTable,
  EmptyState,
  ErrorState,
  FieldWrapper,
  Input,
  PageHeader,
  PasswordInput,
  Select,
  Skeleton,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  createAdminWorker,
  fetchAdminWorkers,
  resetAdminWorkerPassword,
  toggleAdminWorkerStatus,
  updateAdminWorker,
  type AdminWorkerItem,
} from "@/services/adminService";

export function AdminWorkersPage() {
  const { pushToast } = useToast();
  const [workers, setWorkers] = useState<AdminWorkerItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [copiedPw, setCopiedPw] = useState(false);
  const [zone, setZone] = useState("");
  const [specialization, setSpecialization] = useState<"road_repair" | "drainage" | "general">("general");
  const [maxAssignments, setMaxAssignments] = useState(5);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const TYPO_DOMAINS: Record<string, string> = {
    "gmial.com": "gmail.com",
    "gamil.com": "gmail.com",
    "gnail.com": "gmail.com",
    "gmail.co": "gmail.com",
    "gmail.con": "gmail.com",
    "yaho.com": "yahoo.com",
    "hotmial.com": "hotmail.com",
    "outlok.com": "outlook.com",
  };

  const generateStrongPassword = () => {
    const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const lower = "abcdefghijkmnopqrstuvwxyz";
    const nums = "23456789";
    const syms = "!@#$%&*";
    const all = upper + lower + nums + syms;
    const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
    const chars = [pick(upper), pick(lower), pick(nums), pick(syms)];
    for (let i = 0; i < 8; i++) chars.push(pick(all));
    const shuffled = chars.sort(() => Math.random() - 0.5).join("");
    setPassword(shuffled);
    setCopiedPw(false);
  };

  const handleCopyPassword = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopiedPw(true);
      setTimeout(() => setCopiedPw(false), 2000);
    } catch {
      /* clipboard may be blocked in non-HTTPS contexts */
    }
  };

  const passwordChecks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
  };
  const passwordStrong =
    passwordChecks.length && passwordChecks.upper && passwordChecks.lower && passwordChecks.digit;

  const [editingWorker, setEditingWorker] = useState<AdminWorkerItem | null>(null);
  const [toggleTarget, setToggleTarget] = useState<AdminWorkerItem | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminWorkerItem | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setWorkers(await fetchAdminWorkers());
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreateOrEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!editingWorker) {
      const cleanEmail = email.trim().toLowerCase();
      const cleanConfirm = confirmEmail.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
      if (!emailRegex.test(cleanEmail) || cleanEmail.includes("..")) {
        setFormError("Please enter a valid worker email address (e.g., name@domain.com).");
        return;
      }
      const domain = cleanEmail.split("@")[1] ?? "";
      if (TYPO_DOMAINS[domain]) {
        setFormError(`Email domain "${domain}" looks like a typo. Did you mean "@${TYPO_DOMAINS[domain]}"?`);
        return;
      }
      if (cleanEmail !== cleanConfirm) {
        setFormError("Confirm Email Address does not match Email Address. Please double-check for typos.");
        return;
      }
      if (!passwordStrong) {
        setFormError("Password must be at least 8 characters with uppercase, lowercase, and a number.");
        return;
      }
    }

    if (phone.trim()) {
      const digits = phone.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15) {
        setFormError("Phone number must contain 7 to 15 digits (e.g., +92 300 1234567).");
        return;
      }
    }

    setSaving(true);
    try {
      if (editingWorker) {
        await updateAdminWorker(editingWorker.id, {
          full_name: fullName,
          phone: phone || undefined,
          service_zone: zone || undefined,
          specialization,
          max_active_assignments: maxAssignments,
        });
        pushToast({ title: "Worker updated", tone: "success" });
        setEditingWorker(null);
      } else {
        await createAdminWorker({
          full_name: fullName,
          email: email.trim().toLowerCase(),
          confirm_email: confirmEmail.trim().toLowerCase(),
          phone: phone || undefined,
          password,
          service_zone: zone || undefined,
          specialization,
          max_active_assignments: maxAssignments,
        });
        pushToast({ title: "Worker account created securely", tone: "success" });
      }
      setShowCreate(false);
      setFullName("");
      setEmail("");
      setConfirmEmail("");
      setPhone("");
      setPassword("");
      setZone("");
      await load();
    } catch (err) {
      setFormError(extractApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (w: AdminWorkerItem) => {
    setEditingWorker(w);
    setFullName(w.full_name);
    setEmail(w.email);
    setPhone(w.phone ?? "");
    setZone(w.availability?.service_zone ?? "");
    setSpecialization((w.availability?.specialization as typeof specialization) || "general");
    setMaxAssignments(w.availability?.max_active_assignments ?? 5);
    setShowCreate(true);
  };

  const confirmToggle = async () => {
    if (!toggleTarget) return;
    try {
      await toggleAdminWorkerStatus(toggleTarget.id, !toggleTarget.is_active);
      pushToast({
        title: toggleTarget.is_active ? "Worker deactivated" : "Worker activated",
        description: toggleTarget.is_active ? "Active worker sessions were revoked." : undefined,
        tone: "success",
      });
      await load();
    } catch (err) {
      pushToast({ title: "Status update failed", description: extractApiErrorMessage(err), tone: "error" });
    }
  };

  const confirmPasswordReset = async () => {
    if (!resetTarget || resetPassword.length < 8) {
      pushToast({ title: "Password must be at least 8 characters", tone: "error" });
      return;
    }
    try {
      await resetAdminWorkerPassword(resetTarget.id, resetPassword);
      setResetPassword("");
      pushToast({
        title: "Worker credentials reset",
        description: "Prior sessions for this worker have been invalidated.",
        tone: "success",
      });
    } catch (err) {
      pushToast({ title: "Reset failed", description: extractApiErrorMessage(err), tone: "error" });
    }
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Worker Management"
        description="Create, update, activate/deactivate field maintenance accounts and monitor workload capacity."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Workers" },
        ]}
        actions={
          <Button
            onClick={() => {
              setEditingWorker(null);
              setFullName("");
              setEmail("");
              setPhone("");
              setPassword("");
              setZone("");
              setShowCreate((prev) => !prev);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showCreate ? "Close Form" : "Add Worker"}
          </Button>
        }
      />

      {showCreate && (
        <Card className="border-primary/30 shadow-civic">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
              {editingWorker ? `Edit Worker: ${editingWorker.full_name}` : "Create Maintenance Worker (Verified Onboarding)"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateOrEdit} className="grid gap-4 sm:grid-cols-2">
              {formError && (
                <div className="sm:col-span-2">
                  <ErrorState title="Could not save worker" message={formError} />
                </div>
              )}
              <FieldWrapper id="w-name" label="Full Name" required>
                <Input id="w-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </FieldWrapper>
              <FieldWrapper id="w-email" label="Email Address" required>
                <Input
                  id="w-email"
                  type="email"
                  value={email}
                  disabled={Boolean(editingWorker)}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="worker.name@domain.com"
                  required
                />
              </FieldWrapper>
              {!editingWorker && (
                <FieldWrapper
                  id="w-email-confirm"
                  label="Confirm Email Address"
                  helperText="Re-type email carefully to prevent login typos."
                  required
                >
                  <Input
                    id="w-email-confirm"
                    type="email"
                    value={confirmEmail}
                    onChange={(e) => setConfirmEmail(e.target.value)}
                    placeholder="Re-enter worker email"
                    required
                  />
                </FieldWrapper>
              )}
              <FieldWrapper id="w-phone" label="Phone" helperText="7–15 digits (e.g., +92 300 1234567)">
                <Input id="w-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92 300 1234567" />
              </FieldWrapper>
              {!editingWorker && (
                <FieldWrapper id="w-pass" label="Initial Strong Password" required>
                  <div className="space-y-2">
                    <div className="flex gap-1.5">
                      <div className="flex-1">
                        <PasswordInput
                          id="w-pass"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Min 8 chars, A-Z, a-z, 0-9"
                          required
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={generateStrongPassword}
                        title="Generate secure random password"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        Generate
                      </Button>
                      {password && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => void handleCopyPassword()}
                          title="Copy password"
                        >
                          {copiedPw ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className={passwordChecks.length ? "text-primary font-medium" : "text-muted-foreground"}>
                        {passwordChecks.length ? "✓" : "•"} 8+ chars
                      </span>
                      <span className={passwordChecks.upper ? "text-primary font-medium" : "text-muted-foreground"}>
                        {passwordChecks.upper ? "✓" : "•"} Uppercase
                      </span>
                      <span className={passwordChecks.lower ? "text-primary font-medium" : "text-muted-foreground"}>
                        {passwordChecks.lower ? "✓" : "•"} Lowercase
                      </span>
                      <span className={passwordChecks.digit ? "text-primary font-medium" : "text-muted-foreground"}>
                        {passwordChecks.digit ? "✓" : "•"} Number
                      </span>
                    </div>
                  </div>
                </FieldWrapper>
              )}
              <FieldWrapper id="w-spec" label="Specialization">
                <Select
                  id="w-spec"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value as typeof specialization)}
                  options={[
                    { value: "general", label: "General Infrastructure" },
                    { value: "road_repair", label: "Road Repair" },
                    { value: "drainage", label: "Drainage" },
                  ]}
                />
              </FieldWrapper>
              <FieldWrapper id="w-zone" label="Service Zone">
                <Input id="w-zone" value={zone} onChange={(e) => setZone(e.target.value)} placeholder="e.g., Zone 4" />
              </FieldWrapper>
              <FieldWrapper id="w-cap" label="Max Active Assignments">
                <Input
                  id="w-cap"
                  type="number"
                  min={1}
                  max={20}
                  value={maxAssignments}
                  onChange={(e) => setMaxAssignments(Number(e.target.value))}
                />
              </FieldWrapper>
              <div className="flex items-end gap-2 sm:col-span-2">
                <Button type="submit" isLoading={saving}>
                  {editingWorker ? "Save Changes" : "Create Worker Account"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {error && <ErrorState title="Could not load workers" message={error} onRetry={() => void load()} />}

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : workers.length === 0 ? (
        <EmptyState
          title="No maintenance workers registered"
          description="Create your first maintenance worker account to begin assigning approved complaints."
          actionLabel="Add Worker"
          onAction={() => setShowCreate(true)}
        />
      ) : (
        <DataTable
          caption="Maintenance workers directory"
          data={workers}
          rowKey={(w) => w.id}
          columns={[
            {
              key: "name",
              header: "Worker",
              render: (w) => (
                <div>
                  <p className="font-semibold text-navy">{w.full_name}</p>
                  <p className="text-xs text-muted-foreground">ID #{w.id}</p>
                </div>
              ),
            },
            {
              key: "contact",
              header: "Contact",
              render: (w) => (
                <div className="text-xs">
                  <p>{w.email}</p>
                  <p className="text-muted-foreground">{w.phone || "—"}</p>
                </div>
              ),
            },
            {
              key: "spec",
              header: "Specialization",
              render: (w) => (
                <span className="capitalize">
                  {(w.availability?.specialization ?? "general").replace(/_/g, " ")}
                </span>
              ),
            },
            {
              key: "avail",
              header: "Availability",
              render: (w) => (
                <Badge
                  variant={
                    w.availability?.availability_status === "available"
                      ? "success"
                      : w.availability?.availability_status === "busy"
                        ? "warning"
                        : "secondary"
                  }
                >
                  {w.availability?.availability_status ?? "offline"}
                </Badge>
              ),
            },
            {
              key: "workload",
              header: "Active / Completed",
              render: (w) => (
                <span className="font-mono text-xs">
                  {w.availability?.current_active_assignments ?? 0}/
                  {w.availability?.max_active_assignments ?? 5} active &middot;{" "}
                  {w.completed_assignments} done
                </span>
              ),
            },
            {
              key: "status",
              header: "Account",
              render: (w) => (
                <Badge variant={w.is_active ? "success" : "destructive"}>
                  {w.is_active ? "Active" : "Deactivated"}
                </Badge>
              ),
            },
            {
              key: "actions",
              header: "Actions",
              align: "right",
              render: (w) => (
                <div className="flex justify-end gap-1">
                  <Button variant="ghost" size="icon-sm" onClick={() => openEdit(w)} aria-label="Edit worker" title="Edit worker">
                    <UserCog className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      setResetPassword("");
                      setResetTarget(w);
                    }}
                    aria-label="Reset worker password"
                    title="Reset password"
                  >
                    <KeyRound className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setToggleTarget(w)}
                    aria-label={w.is_active ? "Deactivate worker" : "Activate worker"}
                    title={w.is_active ? "Deactivate" : "Activate"}
                  >
                    <Power className={`h-4 w-4 ${w.is_active ? "text-destructive" : "text-primary"}`} />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      <ConfirmationDialog
        open={toggleTarget !== null}
        onClose={() => setToggleTarget(null)}
        onConfirm={() => void confirmToggle()}
        destructive={Boolean(toggleTarget?.is_active)}
        title={
          toggleTarget?.is_active
            ? `Deactivate ${toggleTarget.full_name}?`
            : `Activate ${toggleTarget?.full_name}?`
        }
        description={
          toggleTarget?.is_active
            ? "Deactivating this worker immediately revokes all active login sessions."
            : "Activating this worker restores login access and availability."
        }
        confirmLabel={toggleTarget?.is_active ? "Deactivate" : "Activate"}
      />

      <ConfirmationDialog
        open={resetTarget !== null}
        onClose={() => setResetTarget(null)}
        onConfirm={() => void confirmPasswordReset()}
        title={`Reset Password for ${resetTarget?.full_name}`}
        description="Set a new strong password. Previous sessions for this worker will be invalidated."
        confirmLabel="Reset Password"
      >
        <FieldWrapper id="reset-w-pw" label="New Password (min 8 chars)" required>
          <PasswordInput
            id="reset-w-pw"
            value={resetPassword}
            onChange={(e) => setResetPassword(e.target.value)}
            placeholder="Enter new secure password"
          />
        </FieldWrapper>
      </ConfirmationDialog>
    </PageTransition>
  );
}
