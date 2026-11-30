// @vitest-environment jsdom
// The "next customer gets their own version" proof: a second config, same fixtures, its own words and numbers.
import fs from "node:fs";
import path from "node:path";
import { screen, within } from "@testing-library/react";
import { loadConfig, validateConfig } from "../../../server/config";
import { ROOT } from "../../fixtures";
import { ev, install, renderAt } from "./harness";

const ID = "brandt-voss";
beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("second customer", () => {
  it("validates against the schema, keeps its brand colour, and differs from the first customer", () => {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "customers", ID, "config.json"), "utf8"));
    expect(validateConfig(ROOT, raw, ID)).toEqual([]);
    const loaded = loadConfig(ROOT, ID, {});
    expect(loaded.warnings).toEqual([]);
    expect(loaded.config.brand.primary).toBe("#155e75");
    expect(loaded.config.thresholds.directorListAmount.amount).toBe("5000.00");
    expect(loaded.config.company.name).not.toBe(loadConfig(ROOT, "nordlicht", {}).config.company.name);
  });

  it("renders S9 with its own words, role names, number format and amount line", async () => {
    install({ customer: ID, events: [ev("handover", "practice-manager", "practice_manager", "2026-11-28T09:00:00.000Z")] });
    renderAt("/overview", "managing-partner");
    expect(await screen.findByRole("heading", { level: 1, name: "Partner overview" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Not yet");
    expect(document.title).toBe("Partner overview · Brandt & Voss Architekten PartG");
    const needs = screen.getByRole("heading", { level: 2, name: /What needs a partner: questions above EUR 5\.000,00/ });
    expect(needs).toBeInTheDocument();
    const details = within(screen.getByRole("heading", { level: 2, name: "Details" }).closest("section")!);
    expect(details.getByText("Receivables, before credit notes and overpayments")).toBeInTheDocument();
    expect(screen.getByText(/Handed over .* Not opened yet\./)).toBeInTheDocument();
    expect(screen.getByText("External accountant")).toBeInTheDocument();
    expect(document.body.textContent).toMatch(/EUR [\d.]+,\d{2}/);
    expect(document.body.textContent).not.toMatch(/Nordlicht|Tax advisor/);
  });
});
