import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    // Les machines de GitHub vont parfois presque deux fois moins vite : un test juste sous les
    // 5 s par défaut échouait sans qu'aucune vérification soit fausse (22/12/2026).
    testTimeout: 15_000,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    coverage: {
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/components/ui/**", "src/**/*.test.{ts,tsx}", "src/test/**"],
      reporter: ["text-summary"],
      // Planchers : la part du code couverte ne doit pas baisser (mesurée à 66 / 81 / 49 %
      // le 30/11/2026). À relever quand elle monte, jamais à abaisser sans son accord.
      thresholds: { statements: 66, branches: 81, functions: 49, lines: 66 },
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
