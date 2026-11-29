import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AnswersStore } from "./answersStore";
import { emptyAnswers } from "../src/domain/answers";

let tmp: string;
let store: AnswersStore;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "store-"));
  store = new AnswersStore(path.join(tmp, "answers.json"), "acme");
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const touch = (s: AnswersStore, note = "n") =>
  s.update((cur) => ({ next: { ...cur, notes: [...cur.notes, { id: note, figure: "f", text: note, userId: "u", at: "t" } as never] }, result: null }));

describe("answers file revision", () => {
  it("starts without a revision and counts every write, on disk and in the returned file", async () => {
    expect(store.read().rev ?? 0).toBe(0);
    await touch(store, "a");
    expect(store.read().rev).toBe(1);
    await touch(store, "b");
    await touch(store, "c");
    expect(store.read().rev).toBe(3);
  });

  it("gives the file handed to the caller the new revision", async () => {
    const out = await store.update((cur) => ({ next: { ...cur }, result: null as unknown }));
    void out;
    const file = await store.update((cur) => {
      const next = { ...cur };
      return { next, result: next };
    });
    expect(file.rev).toBe(2);
  });

  it("does not bump the revision when nothing is written", async () => {
    await touch(store);
    await store.update(() => ({ next: null, result: null }));
    expect(store.read().rev).toBe(1);
  });

  it("continues from a file written before revisions existed", async () => {
    fs.writeFileSync(store.file, JSON.stringify(emptyAnswers("acme")));
    await touch(store);
    expect(store.read().rev).toBe(1);
  });
});
