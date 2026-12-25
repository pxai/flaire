const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./e2e",
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: "http://localhost:1420",
  },
  webServer: [
    {
      command: "npm run dev",
      url: "http://localhost:1420",
      reuseExistingServer: !process.env.CI,
      timeout: 10000,
    },
    {
      // The online demo (US-023): the same app on an in-memory sample book
      command: "npm run dev:demo -- --strictPort",
      url: "http://localhost:1422",
      reuseExistingServer: !process.env.CI,
      timeout: 10000,
    },
  ],
});
