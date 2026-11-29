// Vite plugin: mounts the local API on the dev server (`npm start`) and on the preview server (`npm run serve`),
// so the built bundle has the same /api. Config is loaded and validated before the server starts (see
// vite.config.ts), so an invalid config never reaches the browser. Both servers bind to 127.0.0.1 (vite.config.ts).
import type { Connect, Plugin } from "vite";
import { createApi } from "./api.ts";
import type { LoadedConfig } from "./config.ts";

export function localApi(loaded: LoadedConfig): Plugin {
  const mount = (server: { middlewares: Connect.Server }) => {
    const api = createApi({ config: loaded.config, dataDir: loaded.dataDir, answersPath: loaded.answersPath });
    server.middlewares.use((req, res, next) => {
      void api(req, res, next);
    });
  };
  return {
    name: "local-api",
    configureServer: mount,
    configurePreviewServer: mount,
  };
}
