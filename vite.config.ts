import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { ConfigError, customerIdFrom, loadConfig, type LoadedConfig } from "./server/config.ts";
import { localApi } from "./server/plugin.ts";

const root = import.meta.dirname;

function load(): LoadedConfig {
  try {
    const loaded = loadConfig(root, customerIdFrom(root, process.env), process.env);
    console.log(`\n  Customer: ${loaded.config.id}`);
    console.log(`  Data:     ${path.relative(root, loaded.dataDir) || "."}${process.env.DATA_DIR ? " (DATA_DIR)" : ""}`);
    console.log(`  Answers:  ${path.relative(root, loaded.answersPath)}`);
    for (const w of loaded.warnings) console.warn(`  Warning:  ${w}`);
    return loaded;
  } catch (e) {
    if (e instanceof ConfigError) {
      console.error(`\nStart-up stopped. ${e.message}\n`);
      process.exit(1);
    }
    throw e;
  }
}

export default defineConfig(() => {
  const loaded = load();
  return {
    plugins: [react(), tailwindcss(), localApi(loaded)],
    resolve: { alias: { "@": path.resolve(root, "src") } },
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: false,
      cors: false,
      fs: {
        // Only the app source and installed packages are served; data, answers and config go through /api.
        deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.local/**", "**/fixtures/**", "**/customers/**", "**/server/**", "**/docs/**", "**/scripts/**", "**/profile/**", "**/personas/**", "**/brief/**"],
      },
    },
    preview: { host: "127.0.0.1", cors: false },
  };
});
