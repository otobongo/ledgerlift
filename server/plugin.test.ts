import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Plugin } from "vite";
import { localApi } from "./plugin";
import { FIXTURES, testConfig } from "../tests/fixtures";

type Mw = (req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void;
type Hook = (server: { middlewares: { use: (fn: Mw) => void } }) => void;

let tmp: string;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-"));
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

function plugin(): Plugin {
  return localApi({ config: testConfig(), dataDir: FIXTURES, answersPath: path.join(tmp, "answers.json"), warnings: [] });
}

/** Run one of the plugin's server hooks against a fake Vite server and serve the mounted middleware for real. */
async function mounted(hook: "configureServer" | "configurePreviewServer") {
  const used: Mw[] = [];
  const fn = (plugin() as unknown as Record<string, Hook | undefined>)[hook];
  expect(fn, `${hook} is implemented`).toBeTypeOf("function");
  fn!({ middlewares: { use: (m) => used.push(m) } });
  expect(used).toHaveLength(1);
  const server = http.createServer((req, res) => used[0]!(req, res, () => ((res.statusCode = 404), res.end("next"))));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, close: () => new Promise((r) => server.close(r)) };
}

describe("local API plugin", () => {
  it.each(["configureServer", "configurePreviewServer"] as const)("%s mounts the same API", async (hook) => {
    const s = await mounted(hook);
    try {
      const cfg = await fetch(`${s.base}/api/config`);
      expect(cfg.status).toBe(200);
      expect((await cfg.json()).company.name).toBeTruthy();
      expect((await fetch(`${s.base}/api/answers`)).status).toBe(200);
      expect((await fetch(`${s.base}/index.html`)).status).toBe(404); // everything else falls through to the static server
    } finally {
      await s.close();
    }
  });
});
