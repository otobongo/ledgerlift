// S1 and S4: a data file that could not be read is named, and the kinds it feeds say "Not loaded", never 0.
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useWords, type MissingFile } from "@/app/data";
import { Notice } from "./shared";

const FEEDS: Record<string, string[]> = {
  invoices: ["salesInvoice", "supplierInvoice", "creditNote"],
  bankTransactions: ["bankTransaction"],
  partners: ["customer", "supplier"],
};

export function MissingKinds({ missing }: { missing: MissingFile[] }) {
  const t = useWords();
  const files = missing.map((m) => m.file ?? m.key).join(", ");
  const kinds = ["salesInvoice", "supplierInvoice", "creditNote", "bankTransaction", "customer", "supplier"];
  const fileOf = (kind: string) => missing.filter((m) => FEEDS[m.key]?.includes(kind)).map((m) => m.file ?? m.key).join(", ");
  return (
    <section className="flex flex-col gap-3" aria-label={t("s1.missing.title")}>
      <Notice tone="failed" title={t("s1.missing.title")}>
        <p>{t("s1.missing.body", { files, count: missing.length })}</p>
      </Notice>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">{t("s1.col.kind")}</TableHead>
            <TableHead className="text-xs">{t("s1.col.loaded")}</TableHead>
            <TableHead className="text-xs">{t("s1.col.file")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {kinds.map((k) => (
            <TableRow key={k} className="h-10">
              <TableCell className="py-2">{t(`recordKinds.${k}`)}</TableCell>
              <TableCell className="py-2">{t("s1.missing.notLoaded")}</TableCell>
              <TableCell className="py-2 font-mono text-[13px]">{fileOf(k) || ""}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
