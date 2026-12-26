import { useEffect, useState } from "react";
import { KeyRound, Save, Server } from "lucide-react";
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
  PageHeader,
  PasswordInput,
  SuccessMessage,
  useToast,
} from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { extractApiErrorMessage } from "@/services/apiClient";
import { fetchSystemInfo, type SystemInfoData } from "@/services/adminService";
import { changeMyPassword, updateMyProfile } from "@/services/citizenService";

export function AdminSettingsPage() {
  const { user, refreshUser } = useAuth();
  const { pushToast } = useToast();

  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);
  const [pwSaved, setPwSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sysInfo, setSysInfo] = useState<SystemInfoData | null>(null);

  useEffect(() => {
    fetchSystemInfo()
      .then((d) => setSysInfo(d))
      .catch(() => undefined);
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setProfileSaved(false);
    try {
      await updateMyProfile({ full_name: fullName, phone });
      await refreshUser();
      setProfileSaved(true);
      pushToast({ title: "Admin profile updated", tone: "success" });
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
      pushToast({ title: "Admin password updated", tone: "success" });
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Admin Settings & System Information"
        description="Manage your administrator account and view safe non-secret runtime configuration."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Admin", to: "/admin" },
          { label: "Settings" },
        ]}
      />

      {error && <ErrorState title="Settings error" message={error} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Administrator Profile</CardTitle>
            <CardDescription>{user?.email}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {profileSaved && <SuccessMessage title="Profile saved" />}
              <FieldWrapper id="adm-name" label="Full Name" required>
                <Input id="adm-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </FieldWrapper>
              <FieldWrapper id="adm-phone" label="Phone">
                <Input id="adm-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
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
            <CardTitle>Change Password</CardTitle>
            <CardDescription>Immediately invalidates prior admin sessions.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePassword} className="space-y-4">
              {pwSaved && <SuccessMessage title="Password updated" />}
              <FieldWrapper id="adm-cur-pw" label="Current Password" required>
                <PasswordInput
                  id="adm-cur-pw"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </FieldWrapper>
              <FieldWrapper id="adm-new-pw" label="New Password (min 8 chars)" required>
                <PasswordInput
                  id="adm-new-pw"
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

      {sysInfo && (
        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Server className="h-4 w-4 text-primary" aria-hidden="true" />
              Application &amp; Runtime Information (Non-Secret)
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded border bg-background p-3">
              <p className="text-xs text-muted-foreground">Application</p>
              <p className="font-semibold text-navy">
                {sysInfo.app_name} v{sysInfo.app_version}
              </p>
            </div>
            <div className="rounded border bg-background p-3">
              <p className="text-xs text-muted-foreground">Environment</p>
              <Badge variant="success">{sysInfo.environment}</Badge>
            </div>
            <div className="rounded border bg-background p-3">
              <p className="text-xs text-muted-foreground">Database / Storage</p>
              <p className="font-semibold text-navy">
                {sysInfo.database_dialect} / {sysInfo.storage_backend}
              </p>
            </div>
            <div className="rounded border bg-background p-3">
              <p className="text-xs text-muted-foreground">Upload Limit / Duplicate Threshold</p>
              <p className="font-semibold text-navy">
                {sysInfo.max_upload_mb} MB / {(sysInfo.duplicate_threshold * 100).toFixed(0)}%
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </PageTransition>
  );
}
