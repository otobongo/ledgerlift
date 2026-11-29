// Applies the customer's brand colour. The server already replaced a colour under 4.5:1 with its fallback.
// GInspired's own primary (#0b57d0) keeps its exact tonal pair from the stylesheet; any other brand colour
// gets tonal fills derived from it, so the secondary and sidebar-active fills do not stay blue next to it.
const GINSPIRED_PRIMARY = "#0b57d0";
import { primaryColor, type CustomerConfig } from "@/domain/config";

export function applyBrand(config: Pick<CustomerConfig, "brand">): void {
  const { color } = primaryColor(config);
  const root = document.documentElement;
  root.style.setProperty("--primary", color);
  root.style.setProperty("--primary-foreground", "#ffffff");
  const tonal = ["--secondary", "--sidebar-accent"];
  const tonalText = ["--secondary-foreground", "--sidebar-accent-foreground"];
  const custom = color.toLowerCase() !== GINSPIRED_PRIMARY;
  for (const name of tonal) {
    if (custom) root.style.setProperty(name, "color-mix(in oklab, var(--primary) 16%, white)");
    else root.style.removeProperty(name);
  }
  for (const name of tonalText) {
    if (custom) root.style.setProperty(name, "color-mix(in oklab, var(--primary) 40%, black)");
    else root.style.removeProperty(name);
  }
}
