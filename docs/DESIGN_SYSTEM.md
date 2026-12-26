# InfraGuard — Visual Design System & UI Architecture

## 1. Design Philosophy

InfraGuard uses a **light-first, restrained civic technology identity** engineered for three daily audiences:

- **Citizens**: Plain language, high legibility, clear reporting actions, zero visual noise.
- **Administrators**: Structured sidebar navigation, dense-yet-clean tables, clear status badges, quick command menu (`Ctrl+K`).
- **Field Workers**: Mobile-first layout, large 48px+ tap targets, bottom tab navigation, fast photo evidence upload.

We intentionally avoid heavy decorative gradients, excessive glassmorphism, oversized display headings, and distracting motion.

## 2. Color Tokens

Defined in `frontend/src/styles/globals.css`, `frontend/tailwind.config.ts`, and `frontend/src/styles/tokens.ts`:

| Token | Hex | Role |
| --- | --- | --- |
| Deep Navy | `#142C3B` | Headings, Admin Sidebar, Worker Header, Footer |
| Infrastructure Teal | `#176B65` | Primary Buttons, Active Tabs, Focus Rings, Verified States |
| Background | `#F4F6F5` | Global Page Canvas |
| White Surface | `#FFFFFF` | Cards, Modals, Inputs, Tables |
| Amber | `#E7A83E` | In-Progress, Warnings, Highlight Accents |
| Charcoal | `#263746` | Primary Body Copy |
| Muted Grey | `#718096` | Secondary Copy, Captions, Placeholders |
| Error Red | `#C84A4A` | Validation Errors, Destructive Actions, Rejected Status |
| Border Neutral | `#DCE3E1` | Hairline 1px Structural Dividers |

## 3. Typography

- **Headings**: `Plus Jakarta Sans` (weights 500, 600, 700), tight tracking (`tracking-tight`), `#142C3B` Deep Navy.
- **Body & Controls**: `Inter` (weights 400, 500, 600), `#263746` Charcoal.
- **Tabular Numerals**: Used on counters, statistics, complaint IDs, and progress indicators.

## 4. Reusable UI Component Library (`frontend/src/components/ui/`)

All components are exported from `frontend/src/components/ui/index.ts`:

- **Actions**: `Button` (variants: `default`, `navy`, `secondary`, `outline`, `ghost`, `destructive`; sizes: `sm`, `default`, `lg`, `icon`, `icon-sm`; `isLoading` state)
- **Form Controls**: `FieldWrapper`, `Input`, `PasswordInput`, `SearchInput`, `Select`, `Textarea`, `DatePicker`, `FileUploader`
- **Status & Progress**: `Badge`, `StatusBadge` (mapped to InfraGuard complaint lifecycle), `ProgressBar`, `Skeleton`
- **Data & Navigation**: `DataTable` (responsive horizontal scroll), `Pagination`, `Tabs` (keyboard Left/Right), `Breadcrumbs`, `PageHeader`, `DropdownMenu`, `CommandMenu` (`Ctrl+K`)
- **Overlays & Feedback**: `ConfirmationDialog` (Escape + backdrop + ARIA), `Tooltip` (hover + focus), `ToastProvider` / `useToast` (`aria-live="polite"`), `EmptyState`, `ErrorState`, `SuccessMessage`

## 5. Public Website Sections (`frontend/src/components/public/`)

- `Navbar` (with responsive mobile drawer and `Ctrl+K` Command Menu)
- `HeroSection`, `StatisticsSection`, `FeatureGridSection`, `ServiceCard`
- `ProcessTimeline` (GSAP ScrollTrigger staggered reveal)
- `FaqAccordion`, `CtaSection`, `ContactSection`, `Footer`, `FloatingWhatsAppButton`

## 6. Role Dashboard Layouts (`frontend/src/layouts/`)

- **Citizen (`CitizenLayout`)**: Friendly top navigation + quick report CTA + mobile menu.
- **Administrator (`AdminLayout`)**: Deep Navy collapsible desktop sidebar + animated mobile drawer + top operations bar.
- **Worker (`WorkerLayout`)**: Mobile-first container, availability status badge, large action buttons, and 60px bottom navigation bar.

## 7. Animation System & Reduced Motion

- **Motion (`motion/react`)**: Used for page transitions (`PageTransition`), section reveals (`SectionReveal`), animated counters (`AnimatedCounter`), modal/drawer transitions, and tactile button feedback.
- **GSAP + ScrollTrigger**: Used for structured scroll-based reveals (`registerScrollStagger` in `frontend/src/utils/animations.ts`).
- **Accessibility**: Both CSS (`@media (prefers-reduced-motion: reduce)`) and JS (`usePrefersReducedMotion`) disable non-essential motion when requested by the OS/browser.

## 8. Responsive Standards & Live Preview

- Verified layout structure with `overflow-x: clip` and responsive grids across **360px**, **390px**, **768px**, **1024px**, and **1440px** viewports.
- Live interactive component preview is available at **`/design-system`** (and role layout previews at `/citizen`, `/admin`, `/worker`).
