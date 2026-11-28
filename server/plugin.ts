// Vite plugin: mounts the local API on the dev server. Config is loaded and validated before the
// server starts (see vite.config.ts), so an invalid config never reaches the browser.
import type { Plugin } from "vite";
import { createApi } from "./api.ts";
import type { LoadedConfig } from "./config.ts";

export function localApi(loaded: LoadedConfig): Plugin {
  return {
    name: "local-api",
    configureServer(server) {
      const api = createApi({ config: loaded.config, dataDir: loaded.dataDir, answersPath: loaded.answersPath });
      server.middlewares.use((req, res, next) => {
        void api(req, res, next);
      });
    },
  };
}
