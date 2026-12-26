import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "playwright-report",
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
