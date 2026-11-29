// The answers file on disk. Reads tolerate a missing file (no answers yet).
// Writes are atomic (temp file in the same folder, fsync, rename) and serialised in this process.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { emptyAnswers, type AnswersFile } from "../src/domain/answers.ts";

export class AnswersStore {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    readonly file: string,
    private readonly customer: string,
  ) {}

  read(): AnswersFile {
    let text: string;
    try {
      text = fs.readFileSync(this.file, "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return emptyAnswers(this.customer);
      throw e;
    }
    const parsed = JSON.parse(text) as AnswersFile;
    if (parsed.format !== 1 || !Array.isArray(parsed.versions) || !Array.isArray(parsed.notes) || !Array.isArray(parsed.events)) {
      throw new Error("answers_file_unreadable");
    }
    if (parsed.customer !== this.customer) throw new Error("answers_file_other_customer");
    return parsed;
  }

  writeAtomic(next: AnswersFile): void {
    const dir = path.dirname(this.file);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = path.join(dir, `.${path.basename(this.file)}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`);
    const fd = fs.openSync(tmp, "wx", 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(next, null, 2) + "\n");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    try {
      fs.renameSync(tmp, this.file);
    } catch (e) {
      fs.rmSync(tmp, { force: true });
      throw e;
    }
  }

  /** Run read-modify-write steps one at a time. */
  update<T>(fn: (current: AnswersFile) => { next: AnswersFile | null; result: T }): Promise<T> {
    const run = this.queue.then(() => {
      const current = this.read();
      const { next, result } = fn(current);
      if (next) {
        // Stamp the fresh file object itself, so the copy the caller sends back carries the new revision.
        next.rev = (current.rev ?? 0) + 1;
        this.writeAtomic(next);
      }
      return result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}
