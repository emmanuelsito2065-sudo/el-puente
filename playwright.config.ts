import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";

const e2eUrl = (() => {
  const u = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://localhost/elpuente_test");
  u.pathname = "/elpuente_e2e";
  return u.toString();
})();

/**
 * E2E: requiere `npm run build` previo. `npm run test:e2e` prepara la base elpuente_e2e,
 * levanta `next start` en el puerto 3100 contra esa base y ejecuta los flujos.
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", locale: "es-MX", timezoneId: "America/Mazatlan", trace: "off", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npx next start -p 3100",
    url: "http://localhost:3100/api/health",
    reuseExistingServer: false,
    timeout: 120_000,
    env: { DATABASE_URL: e2eUrl, APP_ENV: "test", APP_URL: "http://localhost:3100", STORAGE_DRIVER: "local", STORAGE_LOCAL_DIR: "./storage-e2e", BACKUP_DIR: "./backups-e2e" },
  },
});
