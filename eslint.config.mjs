import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": "error",
      "react-hooks/exhaustive-deps": "error",
      // Signing in or out must reload the page, so that nothing of the previous user stays in memory.
      "@next/next/no-location-assign-relative-destination": "off",
      // Existing screens to improve when they are split into smaller files.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
  globalIgnores([".next/**", "next-env.d.ts", "public/**", "playwright-report/**", "test-results/**"]),
]);
