// Applies the customer's brand colour. The server already replaced a colour under 4.5:1 with stone-900.
import { primaryColor, type CustomerConfig } from "@/domain/config";

export function applyBrand(config: Pick<CustomerConfig, "brand">): void {
  const { color } = primaryColor(config);
  const root = document.documentElement;
  root.style.setProperty("--primary", color);
  root.style.setProperty("--primary-foreground", "#fafaf9");
}
