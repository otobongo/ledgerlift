// The app bar: full window width, sticky, above the sidebar. Company name at top left (a link to the current
// user's start page, or to sign-in when nobody is picked), the one role switch at top right.
import { Link } from "react-router-dom";
import { PanelLeft } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { useConfig, useCurrentUser, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { landingFor, type CustomerConfig } from "@/domain/config";
import { RoleSwitch } from "./demo-user-switch";

function NavToggle() {
  const t = useWords();
  const { toggleSidebar, isMobile, openMobile, open } = useSidebar();
  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-expanded={isMobile ? openMobile : open}
      aria-label={t("nav.toggle")}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
    >
      <PanelLeft aria-hidden className="size-5" strokeWidth={1.75} />
    </button>
  );
}

export function AppHeader({ withSidebar }: { withSidebar: boolean }) {
  const config = useConfig();
  const user = useCurrentUser();
  const home = (() => {
    if (!user) return pathFor("signIn");
    const l = landingFor(config as CustomerConfig, user.user.id);
    return l === "signed" ? pathFor("signed", { n: 1 }) : pathFor(l);
  })();
  return (
    <header className="app-bar">
      {withSidebar && <NavToggle />}
      <Link to={home} className="app-bar-name">
        {config.brand.logo && <img src={config.brand.logo} alt="" className="size-7 shrink-0 object-contain" onError={(e) => (e.currentTarget.style.display = "none")} />}
        <span className="truncate">{config.company.name}</span>
      </Link>
      <div className="ml-auto flex shrink-0 items-center">
        <RoleSwitch />
      </div>
    </header>
  );
}
