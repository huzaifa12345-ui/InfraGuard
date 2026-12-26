import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, MapPin, MessageCircle, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { WHATSAPP_BASE_URL, WHATSAPP_DISPLAY_NUMBER } from "@/components/public/FloatingWhatsAppButton";
import {
  Button,
  Card,
  CardContent,
  ErrorState,
  FieldWrapper,
  Input,
  SuccessMessage,
  Textarea,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import { submitContactInquiry } from "@/services/publicService";

const contactSchema = z.object({
  full_name: z.string().min(2, "Please enter your full name."),
  email: z.string().email("Please enter a valid email address."),
  subject: z.string().min(3, "Please enter a brief subject."),
  message: z.string().min(10, "Please provide at least 10 characters describing your inquiry."),
});

type ContactFormValues = z.infer<typeof contactSchema>;

export function ContactSection() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [referenceId, setReferenceId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
  });

  const onSubmit = async (values: ContactFormValues) => {
    setServerError(null);
    setReferenceId(null);
    try {
      const response = await submitContactInquiry(values);
      setReferenceId(response.reference_id);
      reset();
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
    }
  };

  return (
    <section id="contact" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      <div className="mb-8 max-w-2xl space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Contact &amp; Citizen Assistance
        </p>
        <h2 className="text-2xl font-bold text-navy sm:text-3xl">Get in touch with InfraGuard</h2>
        <p className="text-sm text-muted-foreground">
          Need help reporting a road hazard, tracking a complaint ID, or setting up community
          maintenance coordination? Reach out via WhatsApp or the inquiry form below.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <Card className="shadow-civic">
            <CardContent className="flex items-start gap-3.5 p-5">
              <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-navy">WhatsApp Assistance</h3>
                <p className="text-sm text-muted-foreground">{WHATSAPP_DISPLAY_NUMBER}</p>
                <a
                  href={`${WHATSAPP_BASE_URL}?text=${encodeURIComponent("Hello InfraGuard Support, I need assistance.")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-semibold text-primary hover:underline"
                >
                  Open WhatsApp Chat &rarr;
                </a>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-civic">
            <CardContent className="flex items-start gap-3.5 p-5">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-navy">Support Email (Placeholder)</h3>
                <p className="text-sm text-muted-foreground">support@infraguard.example</p>
                <p className="text-xs text-muted-foreground">
                  Configurable for your local municipal operations inbox.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-civic">
            <CardContent className="flex items-start gap-3.5 p-5">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-navy">Service Coverage</h3>
                <p className="text-sm text-muted-foreground">
                  Urban roads, residential streets, storm drains, and drainage networks.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="shadow-civic lg:col-span-7">
          <CardContent className="p-6">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {referenceId && (
                <SuccessMessage
                  title={`Inquiry received (${referenceId})`}
                  description="Thank you for contacting InfraGuard. Your message has been logged."
                />
              )}
              {serverError && <ErrorState title="Could not send message" message={serverError} />}

              <div className="grid gap-4 sm:grid-cols-2">
                <FieldWrapper
                  id="contact-name"
                  label="Full Name"
                  required
                  error={errors.full_name?.message}
                >
                  <Input
                    id="contact-name"
                    placeholder="Your name"
                    hasError={Boolean(errors.full_name)}
                    {...register("full_name")}
                  />
                </FieldWrapper>

                <FieldWrapper
                  id="contact-email"
                  label="Email Address"
                  required
                  error={errors.email?.message}
                >
                  <Input
                    id="contact-email"
                    type="email"
                    placeholder="you@example.com"
                    hasError={Boolean(errors.email)}
                    {...register("email")}
                  />
                </FieldWrapper>
              </div>

              <FieldWrapper
                id="contact-subject"
                label="Subject"
                required
                error={errors.subject?.message}
              >
                <Input
                  id="contact-subject"
                  placeholder="e.g., Question about tracking my drainage report"
                  hasError={Boolean(errors.subject)}
                  {...register("subject")}
                />
              </FieldWrapper>

              <FieldWrapper
                id="contact-message"
                label="Message"
                required
                error={errors.message?.message}
              >
                <Textarea
                  id="contact-message"
                  placeholder="Write your question or feedback..."
                  hasError={Boolean(errors.message)}
                  {...register("message")}
                />
              </FieldWrapper>

              <Button type="submit" isLoading={isSubmitting}>
                <Send className="h-4 w-4" aria-hidden="true" />
                Send Message
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
