import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3212";
export default defineConfig({
  testDir: "./tests",
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL,
    channel: "chrome",
    colorScheme: "light",
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: {
    command:
      "npm run build && npm run start -- --hostname 127.0.0.1 --port 3212",
    env: { COLAMINAR_MODE: "local", COLAMINAR_TEST: "1" },
    url: baseURL + "/design-system",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
