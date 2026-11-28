// Every word key the code asks for exists in the base words (all customers/_base/words*.en.json files), so a screen never shows "[missing.key]".
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConfigError, loadBaseWords } from "../server/config";
import { hasWord } from "../src/domain/config";
import { NOT_CHECKED } from "../src/domain/handover";
import { ROOT, testConfig } from "./fixtures";

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

describe("words", () => {
  const words = testConfig().words;

  it("every literal t(\"...\") key used under src/ exists", () => {
    const keys = new Set<string>();
    for (const f of walk(path.join(ROOT, "src")).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))) {
      for (const m of fs.readFileSync(f, "utf8").matchAll(/\bt\("([A-Za-z_.]+)"/g)) keys.add(m[1]!);
    }
    expect(keys.size).toBeGreaterThan(5);
    expect([...keys].filter((k) => !hasWord(words, k))).toEqual([]);
  });

  it("every screen, stage status, record kind and not-checked item has a word", () => {
    for (const s of ["signIn", "arrived", "questions", "question", "handover", "signOff", "signed", "advisor", "overview", "source"]) expect(hasWord(words, `screens.${s}`)).toBe(true);
    for (const s of ["loaded", "attention", "running", "notReady", "ready", "handedOver", "opened", "signed"]) expect(hasWord(words, `status.${s}`)).toBe(true);
    for (const k of ["salesInvoice", "supplierInvoice", "creditNote", "bankTransaction", "customer", "supplier"]) expect(hasWord(words, `recordKinds.${k}`)).toBe(true);
    for (const k of NOT_CHECKED) expect(hasWord(words, `notChecked.${k}`)).toBe(true);
    for (const b of testConfig().thresholds.confidenceBands) expect(hasWord(words, `confidenceBands.${b.word}`)).toBe(true);
  });

  it("every question type in the fixtures has a label and an explanation", () => {
    const decisions = JSON.parse(fs.readFileSync(path.join(ROOT, "fixtures", "decisions.json"), "utf8")) as { type: string }[];
    for (const t of new Set(decisions.map((d) => d.type))) {
      expect(hasWord(words, `questionTypes.${t}.label`)).toBe(true);
      expect(hasWord(words, `questionTypes.${t}.explain`)).toBe(true);
    }
  });
});

describe("base words files", () => {
  const tmpBase = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "words-"));
    fs.mkdirSync(path.join(dir, "customers", "_base"), { recursive: true });
    return dir;
  };
  const write = (dir: string, name: string, v: unknown) => fs.writeFileSync(path.join(dir, "customers", "_base", name), JSON.stringify(v));

  it("loads every words*.<language>.json, including the two screen-builder files", () => {
    for (const f of ["words.en.json", "words.s0-s4.en.json", "words.s5-s9.en.json"]) expect(fs.existsSync(path.join(ROOT, "customers", "_base", f))).toBe(true);
    const dir = tmpBase();
    write(dir, "words.en.json", { screens: { arrived: "What arrived" } });
    write(dir, "words.s0-s4.en.json", { screens: { extra: "Extra" }, s1: { title: "S1" } });
    write(dir, "words.de.json", { screens: { arrived: "Angekommen" } });
    expect(loadBaseWords(dir, "en")).toEqual({ screens: { arrived: "What arrived", extra: "Extra" }, s1: { title: "S1" } });
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("a word defined in two files stops start-up and names the key", () => {
    const dir = tmpBase();
    write(dir, "words.en.json", { actions: { save: "Save" } });
    write(dir, "words.s5-s9.en.json", { actions: { save: "Keep" } });
    expect(() => loadBaseWords(dir, "en")).toThrow(ConfigError);
    expect(() => loadBaseWords(dir, "en")).toThrow(/Duplicate word key "actions.save"/);
    write(dir, "words.s5-s9.en.json", { actions: "flat" });
    expect(() => loadBaseWords(dir, "en")).toThrow(/Duplicate word key "actions"/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
