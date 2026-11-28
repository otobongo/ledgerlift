// Test helpers: the scrubbed fixtures and the first customer's config. Tests never read real data.
import fs from "node:fs";
import path from "node:path";
import { customerIdFrom, loadConfig } from "../server/config";
import type { CustomerConfig } from "../src/domain/config";
import type { EngineData } from "../src/domain/types";

export const ROOT = path.resolve(import.meta.dirname, "..");
export const FIXTURES = path.join(ROOT, "fixtures");

function read<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, name), "utf8")) as T;
}

/** A fresh copy each call, so a test may change it. */
export function fixtures(): EngineData {
  return {
    summary: read("summary.json"),
    invoices: read("invoices.json"),
    bankTransactions: read("bank_transactions.json"),
    decisions: read("decisions.json"),
    partners: read("partners.json"),
    accounts: read("accounts.json"),
  };
}

/** The customer the tests run as: the default customer (customers/default.json). */
export const CUSTOMER = customerIdFrom(ROOT, {});

export function testConfig(): CustomerConfig {
  return loadConfig(ROOT, CUSTOMER, {}).config;
}
