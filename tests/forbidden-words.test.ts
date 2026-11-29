// CLAUDE.md rule 5: the customer lives in config. These words must not appear anywhere under src/,
// in file contents or file names. "tool" is matched as a word, so "tooltip" is fine.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./fixtures";

const FORBIDDEN = [/\btools?\b/i, /wholesal/i, /nordlicht/i];

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

describe("customer words stay out of the code", () => {
  const files = walk(path.join(ROOT, "src"));

  it("finds files to check", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it.each(FORBIDDEN.map((r) => [r.source, r] as const))("no file under src/ contains %s", (_, pattern) => {
    const hits = files.filter((f) => pattern.test(path.relative(ROOT, f)) || pattern.test(fs.readFileSync(f, "utf8")));
    expect(hits.map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  it("the check itself catches each word", () => {
    for (const s of ["a tool", "Tools here", "the Wholesaler", "NORDLICHT"]) expect(FORBIDDEN.some((r) => r.test(s))).toBe(true);
    expect(FORBIDDEN.some((r) => r.test("TooltipProvider tooltip"))).toBe(false);
  });
});
