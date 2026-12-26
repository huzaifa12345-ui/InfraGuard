import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { LogIn, ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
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
  useToast,
} from "@/components/ui";
import { useAuth } from "@/contexts/AuthContext";
import { extractApiErrorMessage } from "@/services/apiClient";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      pushToast({
        title: `Welcome back, ${user.full_name}`,
        description: `Signed in as ${user.role}.`,
        tone: "success",
      });
      const nextParam = searchParams.get("next");
      if (nextParam && nextParam.startsWith("/")) {
        navigate(nextParam, { replace: true });
      } else if (user.role === "admin") navigate("/admin");
      else if (user.role === "worker") navigate("/worker");
      else navigate("/citizen");
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
    }
  };

  return (
    <PageTransition className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
      <Card className="shadow-civic-md">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-navy text-white">
            <ShieldCheck className="h-6 w-6 text-amber-civic" aria-hidden="true" />
          </div>
          <CardTitle className="text-2xl">Sign in to InfraGuard</CardTitle>
          <CardDescription>
            Access your Citizen, Administrator, or Maintenance Worker workspace.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {serverError && <ErrorState title="Sign-in failed" message={serverError} />}

            <FieldWrapper id="login-email" label="Email Address" required error={errors.email?.message}>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                hasError={Boolean(errors.email)}
                {...register("email")}
              />
            </FieldWrapper>

            <FieldWrapper id="login-password" label="Password" required error={errors.password?.message}>
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                placeholder="Enter your password"
                hasError={Boolean(errors.password)}
                {...register("password")}
              />
            </FieldWrapper>

            <div className="flex justify-end">
              <Link to="/forgot-password" className="text-xs font-medium text-primary hover:underline">
                Forgot password?
              </Link>
            </div>

            <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign In
            </Button>

            <p className="pt-2 text-center text-sm text-muted-foreground">
              New to InfraGuard?{" "}
              <Link to="/register" className="font-semibold text-primary hover:underline">
                Create a citizen account
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
