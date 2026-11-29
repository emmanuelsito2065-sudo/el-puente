import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "1rem" },
    extend: {
      fontFamily: { sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"] },
      colors: {
        canvas: "#F7F8FA",
        ink: "#171717",
        muted: { DEFAULT: "#6B7280", foreground: "#6B7280" },
        brand: { DEFAULT: "#C62828", 50: "#FDECEC", 100: "#F9D0D0", 600: "#C62828", 700: "#A32020", 800: "#7F1919" },
        positive: { DEFAULT: "#15803D", soft: "#E8F5EC" },
        negative: { DEFAULT: "#DC2626", soft: "#FDECEC" },
        warning: { DEFAULT: "#D97706", soft: "#FEF4E6" },
        info: { DEFAULT: "#2563EB", soft: "#EAF1FE" },
        border: "#E5E7EB",
      },
      borderRadius: { lg: "0.625rem", md: "0.5rem", sm: "0.375rem" },
      boxShadow: { card: "0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)" },
    },
  },
  plugins: [animate],
};
export default config;
