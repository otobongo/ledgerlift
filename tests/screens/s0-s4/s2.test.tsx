// @vitest-environment jsdom
// S2 Questions: the queue, grouped by partner, bulk accept with blocked rows, filters, keyboard.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { buildQueue, queueItems } from "../../../src/domain/queue";
import { fixtures, testConfig } from "../../fixtures";
import { renderAt, setup, version } from "./harness";

const restore: (() => void)[] = [];
const afterTest = (fn: () => void) => restore.push(fn);
afterEach(() => {
  vi.unstubAllGlobals();
  while (restore.length) restore.pop()!();
});
const items = () => queueItems(fixtures(), testConfig(), null);
const rows = () => [...document.querySelectorAll<HTMLAnchorElement>("[data-row-link]")];

describe("S2 Questions", () => {
  it("lists every question grouped by partner with its amount, and the progress line", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    expect(await screen.findByRole("heading", { level: 1, name: "Questions" })).toBeInTheDocument();
    expect(screen.getByText(/0 of 30 answered\. EUR [\d,.]+, USD [\d,.]+ still open\./)).toBeInTheDocument();
    expect(rows().length).toBe(30);
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThan(3);
    expect(screen.queryAllByRole("heading", { level: 3 }).length).toBe(0);
    expect(screen.getAllByText("Open").length).toBe(30);
    // Plain-word question types, not engine ids.
    expect(screen.getAllByText(/Rounding difference/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/uncertain_classification/)).not.toBeInTheDocument();
  });

  it("the amount of a row opens its source", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    const first = items().find((i) => i.amount)!;
    const buttons = await screen.findAllByRole("button", { name: new RegExp(`^Open source of .* on ${first.decision.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });
    await userEvent.click(buttons[0]!);
    expect(await screen.findByRole("dialog", { name: "Where this number came from" })).toBeInTheDocument();
  });

  it("bulk accept: blocked rows say why, eligible ones are accepted and recorded", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    const eligible = items().filter((i) => i.bulk.eligible);
    expect(eligible.length).toBeGreaterThan(0);
    const blockedBox = screen.getByRole("checkbox", { name: `Select ${items().find((i) => i.canChangeVat)!.decision.title}` });
    expect(blockedBox).toBeDisabled();
    expect(blockedBox).toHaveAttribute("title", "Can change VAT. Answer one at a time.");
    const overLimit = items().find((i) => i.bulk.reason === "aboveLimit")!;
    expect(screen.getByRole("checkbox", { name: `Select ${overLimit.decision.title}` })).toHaveAttribute("title", "Above EUR 1,000.00. Answer one at a time.");
    await userEvent.click(screen.getByRole("button", { name: `Select the ${eligible.length} that can be accepted` }));
    await userEvent.click(screen.getByRole("button", { name: `Accept ${eligible.length} suggestion${eligible.length === 1 ? "" : "s"}` }));
    expect(await screen.findByText(new RegExp(`Accepted ${eligible.length} suggestions?\\. Recorded as one bulk action by Finance Lead \\(sample\\)`))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^${eligible.length} of 30 answered`))).toBeInTheDocument();
    expect(ctl.file.versions.length).toBe(eligible.length);
    expect(new Set(ctl.file.versions.map((v) => v.bulkId)).size).toBe(1);
  });

  it("a bulk accept can be undone as one step, and an undo the server refuses keeps the answers and says so", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    const eligible = items().filter((i) => i.bulk.eligible);
    await userEvent.click(screen.getByRole("button", { name: /^Select the \d+ that can be accepted/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Accept \d+ suggestions?$/ }));
    const undo = await screen.findByRole("button", { name: "Undo bulk action" });
    ctl.failPosts = true;
    await userEvent.click(undo);
    expect(await screen.findByText(/The bulk action was not undone\./)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^${eligible.length} of 30 answered`))).toBeInTheDocument();
    ctl.failPosts = false;
    await userEvent.click(screen.getByRole("button", { name: "Undo bulk action" }));
    expect(await screen.findByText(/^0 of 30 answered/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo bulk action" })).not.toBeInTheDocument();
    expect(ctl.file.versions.filter((v) => v.kind === "undo")).toHaveLength(eligible.length);
  });

  it("bulk accept that the server refuses keeps the selection and says nothing was saved", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    ctl.failPosts = true;
    await userEvent.click(screen.getByRole("button", { name: /^Select the \d+ that can be accepted/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Accept \d+ suggestions?$/ }));
    expect(await screen.findByText("The suggestions were not accepted. Nothing was saved.")).toBeInTheDocument();
    expect(screen.getByText(/0 of 30 answered/)).toBeInTheDocument();
  });

  it("a filter narrows the list, and a filter with no results offers Clear filters", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    await userEvent.selectOptions(screen.getByLabelText("Type"), "Rounding difference");
    const roundingCount = items().filter((i) => i.decision.type === "rounding_difference").length;
    expect(rows().length).toBe(roundingCount);
    await userEvent.selectOptions(screen.getByLabelText("Type"), "Overpayment");
    await userEvent.click(screen.getByRole("checkbox", { name: "Can change VAT" }));
    expect(await screen.findByText("No questions match these filters.")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]!);
    await waitFor(() => expect(rows().length).toBe(30));
  });

  it("when everything is answered it says so and points at the hand-over check", async () => {
    const all = fixtures().decisions.map((d, i) => version(i + 1, d.id, d.options[0]!.id));
    setup({ user: "finance-lead", answers: { versions: all } });
    renderAt("/questions");
    expect(await screen.findByText("No open questions. Next, check the books before hand-over.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Check before hand-over" })).toHaveAttribute("href", "/handover");
    expect(screen.getByText(/30 of 30 answered/)).toBeInTheDocument();
  });

  it("is usable by keyboard: arrows move between rows and Enter opens the question", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    const links = rows();
    links[0]!.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(links[1]);
    await userEvent.keyboard("{ArrowDown}{ArrowUp}");
    expect(document.activeElement).toBe(links[1]);
    await userEvent.keyboard("{Enter}");
    const title = links[1]!.querySelector("span")!.textContent!;
    const h1 = await screen.findByRole("heading", { level: 1, name: title });
    await waitFor(() => expect(document.activeElement).toBe(h1));
  });

  it("the tax advisor reads the list but has no bulk accept", async () => {
    setup({ user: "tax-advisor" });
    renderAt("/questions/D0001");
    await screen.findByRole("heading", { level: 1, name: /gross in export is off by 0.01/ });
    expect(screen.queryByRole("button", { name: /^Accept \d+ suggestion/ })).not.toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox", { name: /^Select / }).length).toBe(0);
  });

  it("a server error shows the plain error", async () => {
    setup({ user: "finance-lead", failData: true });
    renderAt("/questions");
    expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
  });
});

describe("S2 rows without an amount", () => {
  it("shows the full partner name, a short no-amount word, and a disabled checkbox with its reason", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    const group = screen.getByRole("region", { name: "Customer 018" });
    const head = within(group).getByRole("heading", { level: 2, name: "Customer 018" });
    expect(head).not.toHaveClass("truncate");
    expect(within(group).queryByText(/No amount on this question/)).not.toBeInTheDocument();
    const row = within(group).getByText("Customer 018 has no country").closest("li")!;
    expect(within(row).getByText("No amount")).toBeInTheDocument();
    const box = within(row).getByRole("checkbox");
    expect(box).toBeDisabled();
    expect(box.getAttribute("title")).toBeTruthy();
  });

  it("marks only the open question's row as selected", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0166");
    await screen.findByRole("heading", { level: 1, name: "Customer 018 has no country" });
    const marked = [...document.querySelectorAll("li[data-selected]")];
    expect(marked.length).toBe(1);
    expect(marked[0]!.textContent).toContain("Customer 018 has no country");
  });
});

describe("S2 calm queue", () => {
  it("shows the bulk bar only once a row is selected, and the select link in the list header", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    expect(screen.queryByRole("button", { name: /^Accept \d+ suggestion/ })).not.toBeInTheDocument();
    const eligible = items().filter((i) => i.bulk.eligible);
    await userEvent.click(screen.getByRole("checkbox", { name: `Select ${eligible[0]!.decision.title}` }));
    expect(screen.getByRole("button", { name: "Accept 1 suggestion" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.queryByRole("button", { name: /^Accept \d+ suggestion/ })).not.toBeInTheDocument();
  });

  it("puts the filters on one line, with the order as its last item", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    const form = screen.getByRole("form", { name: "Filter the questions" });
    const controls = within(form).getAllByRole("combobox");
    expect(controls.map((c) => c.getAttribute("aria-label"))).toEqual(["Type", "Partner", "Group"]);
    expect(within(form).getByRole("checkbox", { name: "Can change VAT" })).toBeInTheDocument();
  });

  it("opens the first open question beside the list at wide widths", async () => {
    setup({ user: "finance-lead" });
    const original = window.matchMedia;
    afterTest(() => (window.matchMedia = original));
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
    renderAt("/questions");
    const first = buildQueue(items(), testConfig())[0]!.items[0]!;
    expect(await screen.findByRole("heading", { level: 1, name: first.decision.title })).toBeInTheDocument();
  });

  it("keeps the list when the width is narrow", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    expect(await screen.findByRole("heading", { level: 1, name: "Questions" })).toBeInTheDocument();
  });

  it("says on the row and in the detail that the engine's currency label is wrong", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0123");
    await screen.findByRole("heading", { level: 1, name: /Customer 018 paid 10\.01 USD more/ });
    expect(screen.getAllByText("The engine labels this amount EUR; the invoice is in USD.").length).toBe(3); // two list rows and the detail
    expect(screen.getAllByText("USD 10.01").length).toBeGreaterThan(0);
    expect(screen.getAllByText("In a currency the limit does not cover. Answer one at a time.").length).toBeGreaterThan(0);
  });
});

describe("S2 groups", () => {
  it("collapses a group that is fully answered, and Show opens it", async () => {
    const it0 = items();
    // Answer every question of the first group's partner so that group is closed.
    const target = it0.find((i) => i.partnerId)!;
    const same = it0.filter((i) => i.partnerId === target.partnerId);
    setup({ user: "finance-lead", answers: { versions: same.map((i, n) => version(n + 1, i.decision.id, i.decision.options[0]!.id)) } });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    expect(rows().length).toBe(30 - same.length);
    const show = screen.getAllByRole("button", { name: "Show" })[0]!;
    await userEvent.click(show);
    expect(rows().length).toBe(30);
    expect(within(show.closest("section")!).getAllByText("Answered").length).toBe(same.length);
  });
});
