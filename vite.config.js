import { defineConfig } from "vite";

const basePath = process.env.GITHUB_ACTIONS === "true"
  ? "/Kormochitro/"
  : "/";

export default defineConfig({
  base: basePath
});
