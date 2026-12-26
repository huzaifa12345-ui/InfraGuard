import { useEffect, useState } from "react";
import { KeyRound, LogOut, Save, Shield } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { PageTransition } from "@/components/common/MotionPrimitives";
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
  PasswordInput,
  Select,
  SuccessMessage,
  useToast,
} from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { extractApiErrorMessage } from "@/services/apiClient";
import { changeMyPassword, updateMyProfile } from "@/services/citizenService";
import {
  fetchWorkerAvailability,
  updateWorkerAvailabilityApi,
  type WorkerAvailabilityData,
} from "@/services/workerService";

export function WorkerProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [avail, setAvail] = useState<WorkerAvailabilityData | null>(null);
  const [availStatus, setAvailStatus] = useState<"available" | "busy" | "on_leave" | "offline">("available");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [availSaved, setAvailSaved] = useState(false);
  const [pwSaved, setPwSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    fetchWorkerAvailability(user.id)
      .then((a) => {
        setAvail(a);
        setAvailStatus(a.availability_status);
      })
      .catch(() => undefined);
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setProfileSaved(false);
    try {
      await updateMyProfile({ full_name: fullName, phone });
      await refreshUser();
      setProfileSaved(true);
      pushToast({ title: "Worker profile saved", tone: "success" });
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleUpdateAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setAvailSaved(false);
    try {
      const updated = await updateWorkerAvailabilityApi(user.id, availStatus);
      setAvail(updated);
      setAvailSaved(true);
      pushToast({ title: "Availability updated", tone: "success" });
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPwSaved(false);
    try {
      await changeMyPassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setPwSaved(true);
      pushToast({ title: "Password updated", tone: "success" });
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <PageTransition className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">Worker Profile &amp; Availability</h1>
          <p className="text-sm text-muted-foreground">
            Account activation is managed exclusively by administrators.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void handleLogout()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign Out
        </Button>
      </div>

      {error && <ErrorState title="Update failed" message={error} />}

      {/* Availability Control */}
      <Card className="shadow-civic">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Duty Availability</CardTitle>
              <CardDescription>
                Zone: {avail?.service_zone ?? "Assigned by admin"} &middot; Active Load:{" "}
                {avail?.current_active_assignments ?? 0}/{avail?.max_active_assignments ?? 5}
              </CardDescription>
            </div>
            <Badge variant="success">
              <Shield className="h-3 w-3" aria-hidden="true" />
              {user?.is_active ? "Active Account" : "Inactive"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpdateAvailability} className="space-y-3">
            {availSaved && <SuccessMessage title="Availability status updated" />}
            <FieldWrapper id="w-avail" label="Current Duty Status">
              <Select
                id="w-avail"
                value={availStatus}
                onChange={(e) => setAvailStatus(e.target.value as typeof availStatus)}
                options={[
                  { value: "available", label: "Available for Dispatch" },
                  { value: "busy", label: "Busy on Site" },
                  { value: "on_leave", label: "On Leave" },
                  { value: "offline", label: "Offline / Off Shift" },
                ]}
              />
            </FieldWrapper>
            <Button type="submit" size="lg" className="w-full sm:w-auto">
              Update Availability
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Personal Info & Password */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="text-base">Personal Details</CardTitle>
            <CardDescription>{user?.email}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {profileSaved && <SuccessMessage title="Profile updated" />}
              <FieldWrapper id="wp-name" label="Full Name" required>
                <Input id="wp-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </FieldWrapper>
              <FieldWrapper id="wp-phone" label="Phone Number">
                <Input id="wp-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </FieldWrapper>
              <Button type="submit">
                <Save className="h-4 w-4" aria-hidden="true" />
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="text-base">Change Password</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-4">
              {pwSaved && <SuccessMessage title="Password changed" />}
              <FieldWrapper id="wp-cur" label="Current Password" required>
                <PasswordInput
                  id="wp-cur"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </FieldWrapper>
              <FieldWrapper id="wp-new" label="New Password (min 8 chars)" required>
                <PasswordInput
                  id="wp-new"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </FieldWrapper>
              <Button type="submit" variant="navy">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
