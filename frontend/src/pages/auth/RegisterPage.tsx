import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck, UserPlus } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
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

const registerSchema = z
  .object({
    full_name: z.string().min(2, "Full name must be at least 2 characters."),
    email: z.string().email("Please enter a valid email address."),
    phone: z.string().max(30, "Phone number is too long.").optional(),
    password: z.string().min(8, "Password must be at least 8 characters."),
    confirm_password: z.string().min(8, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

type RegisterValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterValues) => {
    setServerError(null);
    try {
      const user = await registerAccount({
        full_name: values.full_name,
        email: values.email,
        phone: values.phone || undefined,
        password: values.password,
        role: "citizen",
      });
      pushToast({
        title: "Account created",
        description: `Welcome to InfraGuard, ${user.full_name}.`,
        tone: "success",
      });
      navigate("/citizen");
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
          <CardTitle className="text-2xl">Citizen Registration</CardTitle>
          <CardDescription>
            Create an InfraGuard account to submit road and drainage complaints and track repairs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {serverError && <ErrorState title="Registration failed" message={serverError} />}

            <FieldWrapper
              id="reg-name"
              label="Full Name"
              required
              error={errors.full_name?.message}
            >
              <Input
                id="reg-name"
                autoComplete="name"
                placeholder="Ayesha Khan"
                hasError={Boolean(errors.full_name)}
                {...register("full_name")}
              />
            </FieldWrapper>

            <FieldWrapper
              id="reg-email"
              label="Email Address"
              required
              error={errors.email?.message}
            >
              <Input
                id="reg-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                hasError={Boolean(errors.email)}
                {...register("email")}
              />
            </FieldWrapper>

            <FieldWrapper
              id="reg-phone"
              label="Phone Number (Optional)"
              helperText="Used only for repair status updates; never shown publicly."
              error={errors.phone?.message}
            >
              <Input
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                placeholder="+92 300 0000000"
                hasError={Boolean(errors.phone)}
                {...register("phone")}
              />
            </FieldWrapper>

            <FieldWrapper
              id="reg-password"
              label="Password"
              required
              helperText="Minimum 8 characters."
              error={errors.password?.message}
            >
              <PasswordInput
                id="reg-password"
                autoComplete="new-password"
                placeholder="Create a strong password"
                hasError={Boolean(errors.password)}
                {...register("password")}
              />
            </FieldWrapper>

            <FieldWrapper
              id="reg-confirm"
              label="Confirm Password"
              required
              error={errors.confirm_password?.message}
            >
              <PasswordInput
                id="reg-confirm"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                hasError={Boolean(errors.confirm_password)}
                {...register("confirm_password")}
              />
            </FieldWrapper>

            <Button type="submit" className="w-full" size="lg" isLoading={isSubmitting}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Create Citizen Account
            </Button>

            <p className="pt-2 text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
