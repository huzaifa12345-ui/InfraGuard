/** Canonical design tokens for InfraGuard (aligned with globals.css & tailwind.config.ts). */

export const designTokens = {
  colors: {
    deepNavy: "#142C3B",
    infrastructureTeal: "#176B65",
    background: "#F4F6F5",
    white: "#FFFFFF",
    amber: "#E7A83E",
    charcoal: "#263746",
    mutedGrey: "#718096",
    errorRed: "#C84A4A",
    border: "#DCE3E1",
  },
  typography: {
    headingFont: "Plus Jakarta Sans",
    bodyFont: "Inter",
  },
  radii: {
    sm: "0.25rem",
    md: "0.375rem",
    lg: "0.5rem",
    xl: "0.75rem",
  },
  breakpoints: {
    mobileSm: 360,
    mobile: 390,
    tablet: 768,
    laptop: 1024,
    desktop: 1440,
  },
} as const;
