import { MessageCircle } from "lucide-react";

export const WHATSAPP_DISPLAY_NUMBER = "+92 3239989100";
export const WHATSAPP_BASE_URL = "https://wa.me/923239989100";

export interface FloatingWhatsAppButtonProps {
  prefilledMessage?: string;
}

export function FloatingWhatsAppButton({
  prefilledMessage = "Hello InfraGuard Support, I would like assistance with reporting or tracking a road or drainage issue.",
}: FloatingWhatsAppButtonProps) {
  const href = `${WHATSAPP_BASE_URL}?text=${encodeURIComponent(prefilledMessage)}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with InfraGuard support on WhatsApp (+92 3239989100)"
      className="fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-white shadow-civic-lg transition-transform duration-150 hover:scale-[1.03] hover:bg-teal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <MessageCircle className="h-5 w-5" aria-hidden="true" />
      <span className="hidden sm:inline">WhatsApp Help</span>
    </a>
  );
}
