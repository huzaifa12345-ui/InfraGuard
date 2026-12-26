import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: "1rem",
        sm: "1.5rem",
        lg: "2rem",
      },
      screens: {
        "2xl": "1280px",
      },
    },
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        heading: [
          '"Plus Jakarta Sans"',
          "Inter",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
      },
      colors: {
        navy: {
          DEFAULT: "#142C3B",
          light: "#1E3F54",
          dark: "#0D1E29",
        },
        teal: {
          DEFAULT: "#176B65",
          hover: "#125853",
          soft: "#E7F2F1",
        },
        amber: {
          civic: "#E7A83E",
          soft: "#FDF5E6",
          dark: "#9A6712",
        },
        charcoal: "#263746",
        danger: {
          DEFAULT: "#C84A4A",
          soft: "#FAECEC",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        civic: "0 1px 2px rgba(20, 44, 59, 0.05), 0 1px 3px rgba(20, 44, 59, 0.04)",
        "civic-md": "0 4px 12px rgba(20, 44, 59, 0.07), 0 1px 3px rgba(20, 44, 59, 0.04)",
        "civic-lg": "0 12px 28px rgba(20, 44, 59, 0.10), 0 2px 6px rgba(20, 44, 59, 0.04)",
      },
    },
  },
  plugins: [],
};

export default config;
