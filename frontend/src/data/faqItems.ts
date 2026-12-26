import type { FaqItem } from "@/components/public/FaqAccordion";

export const INFRAGUARD_FAQS: FaqItem[] = [
  {
    question: "How can I report a road problem?",
    answer:
      "Click 'Report an Issue', sign in or register as a citizen, select the road issue category (such as pothole, road crack, or damaged surface), pin the location on the map, attach a photo, and submit. You immediately receive a unique tracking ID like IG-2026-00001.",
  },
  {
    question: "Can I report drainage issues?",
    answer:
      "Yes. InfraGuard handles blocked drains, street waterlogging, overflowing storm drains, sewer overflows, and broken or missing drainage covers alongside road maintenance reports.",
  },
  {
    question: "Do I need to share my location?",
    answer:
      "Sharing GPS coordinates is optional and only used to pinpoint the infrastructure hazard accurately. You are never required to grant browser GPS access to submit a report.",
  },
  {
    question: "Can I manually select my location?",
    answer:
      "Yes. If you prefer not to use automatic GPS or are reporting an issue after leaving the area, you can manually place a pin on the map and type the street address or nearest landmark.",
  },
  {
    question: "How do I track my complaint?",
    answer:
      "Use the Track Complaint section on the homepage or visit the dedicated Track page, enter your complaint ID (e.g., IG-2026-00001), and view the live status badge and timestamped timeline.",
  },
  {
    question: "What happens if a similar complaint already exists?",
    answer:
      "InfraGuard checks nearby coordinates and issue descriptions to flag potential duplicates. Administrators review matches and link duplicate reports to the primary work order so crews are not dispatched twice.",
  },
  {
    question: "Who assigns maintenance workers?",
    answer:
      "Authorized InfraGuard administrators review incoming complaints, assess severity, check worker availability and service zones, and assign the task to an appropriate field maintenance worker.",
  },
  {
    question: "How is completed work verified?",
    answer:
      "After finishing a repair, the assigned maintenance worker uploads post-repair photographic evidence and field notes. An administrator reviews and verifies the evidence before closing the complaint as Resolved.",
  },
];
