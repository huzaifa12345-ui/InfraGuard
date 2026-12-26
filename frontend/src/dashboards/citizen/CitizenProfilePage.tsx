import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, LogOut, Save, Shield } from "lucide-react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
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
import { changeMyPassword, updateMyProfile } from "@/services/citizenService";

const profileSchema = z.object({
  full_name: z.string().min(2, "Full name must be at least 2 characters."),
  phone: z.string().max(30, "Phone number is too long.").optional(),
});

const passwordSchema = z
  .object({
    current_password: z.string().min(1, "Current password is required."),
    new_password: z.string().min(8, "New password must be at least 8 characters."),
    confirm_password: z.string().min(8, "Please confirm your new password."),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

export function CitizenProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaved, setPwSaved] = useState(false);

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: user?.full_name ?? "",
      phone: user?.phone ?? "",
    },
  });

  const pwForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
  });

  const handleSaveProfile = async (values: z.infer<typeof profileSchema>) => {
    setProfileError(null);
    setProfileSaved(false);
    try {
      await updateMyProfile({ full_name: values.full_name, phone: values.phone });
      await refreshUser();
      setProfileSaved(true);
      pushToast({ title: "Profile updated", tone: "success" });
    } catch (err) {
      setProfileError(extractApiErrorMessage(err));
    }
  };

  const handleChangePassword = async (values: z.infer<typeof passwordSchema>) => {
    setPwError(null);
    setPwSaved(false);
    try {
      await changeMyPassword({
        current_password: values.current_password,
        new_password: values.new_password,
      });
      pwForm.reset();
      setPwSaved(true);
      pushToast({ title: "Password updated", description: "Other sessions were invalidated.", tone: "success" });
    } catch (err) {
      setPwError(extractApiErrorMessage(err));
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="My Profile"
        description="Manage your personal contact information and account security."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Citizen", to: "/citizen" },
          { label: "Profile" },
        ]}
        actions={
          <Button variant="outline" onClick={() => void handleLogout()}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-civic">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Personal Information</CardTitle>
                <CardDescription>Account role cannot be modified by users</CardDescription>
              </div>
              <Badge variant="success">
                <Shield className="h-3 w-3" aria-hidden="true" />
                {user?.role ?? "citizen"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={profileForm.handleSubmit(handleSaveProfile)} className="space-y-4" noValidate>
              {profileSaved && <SuccessMessage title="Profile saved successfully" />}
              {profileError && <ErrorState title="Could not update profile" message={profileError} />}

              <FieldWrapper id="prof-email" label="Email Address" helperText="Used for sign-in.">
                <Input id="prof-email" value={user?.email ?? ""} disabled />
              </FieldWrapper>

              <FieldWrapper
                id="prof-name"
                label="Full Name"
                required
                error={profileForm.formState.errors.full_name?.message}
              >
                <Input
                  id="prof-name"
                  hasError={Boolean(profileForm.formState.errors.full_name)}
                  {...profileForm.register("full_name")}
                />
              </FieldWrapper>

              <FieldWrapper
                id="prof-phone"
                label="Phone Number"
                error={profileForm.formState.errors.phone?.message}
              >
                <Input
                  id="prof-phone"
                  placeholder="+92 300 0000000"
                  hasError={Boolean(profileForm.formState.errors.phone)}
                  {...profileForm.register("phone")}
                />
              </FieldWrapper>

              <Button type="submit" isLoading={profileForm.formState.isSubmitting}>
                <Save className="h-4 w-4" aria-hidden="true" />
                Save Changes
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="shadow-civic">
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
            <CardDescription>
              Updating your password immediately revokes any other active sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={pwForm.handleSubmit(handleChangePassword)} className="space-y-4" noValidate>
              {pwSaved && <SuccessMessage title="Password changed successfully" />}
              {pwError && <ErrorState title="Password update failed" message={pwError} />}

              <FieldWrapper
                id="pw-current"
                label="Current Password"
                required
                error={pwForm.formState.errors.current_password?.message}
              >
                <PasswordInput
                  id="pw-current"
                  hasError={Boolean(pwForm.formState.errors.current_password)}
                  {...pwForm.register("current_password")}
                />
              </FieldWrapper>

              <FieldWrapper
                id="pw-new"
                label="New Password"
                required
                error={pwForm.formState.errors.new_password?.message}
              >
                <PasswordInput
                  id="pw-new"
                  hasError={Boolean(pwForm.formState.errors.new_password)}
                  {...pwForm.register("new_password")}
                />
              </FieldWrapper>

              <FieldWrapper
                id="pw-confirm"
                label="Confirm New Password"
                required
                error={pwForm.formState.errors.confirm_password?.message}
              >
                <PasswordInput
                  id="pw-confirm"
                  hasError={Boolean(pwForm.formState.errors.confirm_password)}
                  {...pwForm.register("confirm_password")}
                />
              </FieldWrapper>

              <Button type="submit" variant="navy" isLoading={pwForm.formState.isSubmitting}>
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
