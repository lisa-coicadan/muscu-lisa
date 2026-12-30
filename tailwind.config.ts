import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      colors: {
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
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        surface: {
          DEFAULT: "hsl(var(--surface))",
          foreground: "hsl(var(--surface-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: "hsl(var(--warning))",
        anomaly: {
          DEFAULT: "hsl(var(--anomaly))",
          foreground: "hsl(var(--anomaly-foreground))",
        },
        "accent-purple": "hsl(var(--accent-purple))",
        "accent-blue": "hsl(var(--accent-blue))",
        tab: {
          active: "hsl(var(--tab-active))",
          inactive: "hsl(var(--tab-inactive))",
        },
        progress: {
          track: "hsl(var(--progress-track))",
          fill: "hsl(var(--progress-fill))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        sans: ['"Space Grotesk"', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      keyframes: {
        "like": {
          "0%": { transform: "scale(0.6)" },
          "45%": { transform: "scale(1.45)" },
          "100%": { transform: "scale(1)" },
        },
        // Champ de commentaire : la place s'ouvre, puis le champ apparaît.
        "field-in": {
          from: { opacity: "0", maxHeight: "0", marginTop: "0" },
          to: { opacity: "1", maxHeight: "4rem" },
        },
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "pulse-glow": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
        "page-in": {
          from: { transform: "translateX(100%)" },
          to: { transform: "translateX(0)" },
        },
        // Fermeture d'une page par la flèche : elle repart vers la droite, comme elle est arrivée.
        "page-out": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(100%)" },
        },
        "slide-up": {
          from: { transform: "translateY(8px)", opacity: "0" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "set-pulse": {
          "0%": { transform: "scale(1)" },
          "40%": { transform: "scale(1.4)" },
          "70%": { transform: "scale(0.92)" },
          "100%": { transform: "scale(1)" },
        },
        "panel-in": {
          from: { opacity: "0", transform: "translateY(-8px) scaleY(0.96)" },
          to: { opacity: "1", transform: "translateY(0) scaleY(1)" },
        },
        "panel-out": {
          from: { opacity: "1", transform: "translateY(0) scaleY(1)" },
          to: { opacity: "0", transform: "translateY(-8px) scaleY(0.96)" },
        },
        "level-glow": {
          "0%": { boxShadow: "0 0 0 0 hsl(var(--accent-blue) / 0)" },
          "35%": { boxShadow: "0 0 0 3px hsl(var(--accent-blue) / 0.7), 0 0 22px hsl(var(--accent-blue) / 0.5)" },
          "100%": { boxShadow: "0 0 0 0 hsl(var(--accent-blue) / 0)" },
        },
        "btn-pulse": {
          "0%": { transform: "scale(1)" },
          "40%": { transform: "scale(1.06)" },
          "100%": { transform: "scale(1)" },
        },
        "saved-veil": {
          "0%": { opacity: "0" },
          "15%, 75%": { opacity: "1" },
          "100%": { opacity: "0" },
        },
        "saved-pop": {
          "0%": { transform: "scale(0.3)" },
          "25%": { transform: "scale(1.18)" },
          "40%, 100%": { transform: "scale(1)" },
        },
        "level-pop": {
          "0%": { opacity: "0", transform: "scale(0.6)" },
          "45%": { opacity: "1", transform: "scale(1.07)" },
          "70%": { transform: "scale(0.97)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "timer-grow": {
          from: { opacity: "0", transform: "scale(0.2)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        "timer-fold": {
          from: { opacity: "1", transform: "scale(1)" },
          to: { opacity: "0", transform: "scale(0.2)" },
        },
        spark: {
          "0%": { opacity: "0", transform: "translate(0, 0)" },
          "20%": { opacity: "1" },
          "100%": { opacity: "0", transform: "translate(var(--spark-x), var(--spark-y))" },
        },
      },
      animation: {
        "like": "like 0.45s ease-out",
        "field-in": "field-in 0.3s cubic-bezier(.22,1,.36,1)",
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "pulse-glow": "pulse-glow 2s ease-in-out infinite",
        "slide-up": "slide-up 0.3s ease-out",
        "page-in": "page-in 0.28s cubic-bezier(.22,1,.36,1)",
        "page-out": "page-out 0.2s cubic-bezier(.4,0,1,1) forwards",
        // Changement d'onglet : volontairement court, vu des dizaines de fois par séance.
        "tab-fade": "fade-in 0.15s ease-out",
        // Durées alignées sur les minuteries de CheckPulse, SavedCheckOverlay et LevelUpSparks.
        "set-pulse": "set-pulse 0.4s ease-out",
        "saved-veil": "saved-veil 1.2s ease-out both",
        "saved-pop": "saved-pop 1.1s ease-out both",
        "panel-in": "panel-in 0.25s ease-out both",
        "panel-out": "panel-out 0.2s ease-in both",
        "level-glow": "level-glow 1.4s ease-out 0.5s 1",
        "btn-pulse": "btn-pulse 0.4s ease-out both",
        "level-pop": "level-pop 0.6s ease-out",
        spark: "spark 1.1s ease-out 0.15s",
        "timer-grow": "timer-grow 0.2s ease-out",
        // Durée alignée sur FOLD_MS (RestTimer).
        "timer-fold": "timer-fold 0.16s ease-in forwards",
        // Voile des fenêtres de confirmation (leur contenu zoome, voir src/index.css).
        "fade-in": "fade-in 0.15s ease-out",
      },
    },
  },
  plugins: [animate],
} satisfies Config;
