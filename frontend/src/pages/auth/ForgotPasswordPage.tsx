import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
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
  SuccessMessage,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { confirmPasswordReset, requestPasswordReset } from "@/services/citizenService";

const requestSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
});

const confirmSchema = z
  .object({
    token: z.string().min(10, "Please paste your password reset token."),
    new_password: z.string().min(8, "New password must be at least 8 characters."),
    confirm_password: z.string().min(8, "Please confirm your new password."),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

export function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "confirm" | "done">("request");
  const [devToken, setDevToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reqForm = useForm<z.infer<typeof requestSchema>>({
    resolver: zodResolver(requestSchema),
  });
  const confirmForm = useForm<z.infer<typeof confirmSchema>>({
    resolver: zodResolver(confirmSchema),
  });

  const handleRequest = async (values: z.infer<typeof requestSchema>) => {
    setError(null);
    try {
      const data = await requestPasswordReset(values.email);
      if (data.dev_reset_token) {
        setDevToken(data.dev_reset_token);
        confirmForm.setValue("token", data.dev_reset_token);
      }
      setStep("confirm");
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleConfirm = async (values: z.infer<typeof confirmSchema>) => {
    setError(null);
    try {
      await confirmPasswordReset(values.token, values.new_password);
      setStep("done");
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  return (
    <PageTransition className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
      <Card className="shadow-civic-md">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-navy text-white">
            <ShieldCheck className="h-6 w-6 text-amber-civic" aria-hidden="true" />
          </div>
          <CardTitle className="text-2xl">Reset Password</CardTitle>
          <CardDescription>
            Request a secure password reset token and choose a new password.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && <ErrorState title="Password reset error" message={error} />}

          {step === "request" && (
            <form onSubmit={reqForm.handleSubmit(handleRequest)} className="space-y-4" noValidate>
              <FieldWrapper
                id="reset-email"
                label="Account Email"
                required
                error={reqForm.formState.errors.email?.message}
              >
                <Input
                  id="reset-email"
                  type="email"
                  placeholder="you@example.com"
                  hasError={Boolean(reqForm.formState.errors.email)}
                  {...reqForm.register("email")}
                />
              </FieldWrapper>
              <Button
                type="submit"
                size="lg"
                className="w-full"
                isLoading={reqForm.formState.isSubmitting}
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                Request Reset Token
              </Button>
            </form>
          )}

          {step === "confirm" && (
            <form onSubmit={confirmForm.handleSubmit(handleConfirm)} className="space-y-4" noValidate>
              <SuccessMessage
                title="Reset request submitted"
                description={
                  devToken
                    ? "Local development mode: your reset token has been pre-filled below."
                    : "If an active account matches that email, paste the reset token sent to you below."
                }
              />
              <FieldWrapper
                id="reset-token"
                label="Reset Token"
                required
                error={confirmForm.formState.errors.token?.message}
              >
                <Input
                  id="reset-token"
                  placeholder="Paste your reset token"
                  hasError={Boolean(confirmForm.formState.errors.token)}
                  {...confirmForm.register("token")}
                />
              </FieldWrapper>
              <FieldWrapper
                id="reset-new-pw"
                label="New Password"
                required
                error={confirmForm.formState.errors.new_password?.message}
              >
                <PasswordInput
                  id="reset-new-pw"
                  placeholder="Minimum 8 characters"
                  hasError={Boolean(confirmForm.formState.errors.new_password)}
                  {...confirmForm.register("new_password")}
                />
              </FieldWrapper>
              <FieldWrapper
                id="reset-confirm-pw"
                label="Confirm New Password"
                required
                error={confirmForm.formState.errors.confirm_password?.message}
              >
                <PasswordInput
                  id="reset-confirm-pw"
                  placeholder="Re-enter new password"
                  hasError={Boolean(confirmForm.formState.errors.confirm_password)}
                  {...confirmForm.register("confirm_password")}
                />
              </FieldWrapper>
              <Button
                type="submit"
                size="lg"
                className="w-full"
                isLoading={confirmForm.formState.isSubmitting}
              >
                Update Password
              </Button>
            </form>
          )}

          {step === "done" && (
            <div className="space-y-4">
              <SuccessMessage
                title="Password updated successfully"
                description="Previous sessions have been invalidated. You can now sign in with your new password."
              />
              <Button size="lg" className="w-full" asChild>
                <Link to="/login">Go to Sign In</Link>
              </Button>
            </div>
          )}

          <p className="pt-2 text-center text-sm text-muted-foreground">
            Remembered your password?{" "}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
