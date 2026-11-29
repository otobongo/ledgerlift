// shadcn Sidebar with each stage's live status (design brief section 3). Items come from the role's screens.
import { NavLink, useLocation } from "react-router-dom";
import { FileStack, ListChecks, Send, ClipboardCheck, LayoutDashboard, PenLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useCurrentUser, useFormat, useStages, useWords } from "@/app/data";
import { NAV_SCREENS, pathFor } from "@/app/routes";
import type { RoleConfig, Screen } from "@/domain/config";

const ICONS: Partial<Record<Screen, typeof FileStack>> = {
  arrived: FileStack,
  questions: ListChecks,
  handover: Send,
  signOff: PenLine,
  advisor: ClipboardCheck,
  overview: LayoutDashboard,
};

export function navScreens(screens: Screen[]): Screen[] {
  return screens.filter((s) => NAV_SCREENS.includes(s));
}

/** The role's sidebar groups from config (nav), limited to its screens; without nav, one group with no label. */
export function navGroups(role: RoleConfig): { group?: string; screens: Screen[] }[] {
  const allowed = navScreens(role.screens);
  const groups = (role.nav ?? [{ screens: allowed }]).map((g) => ({ ...g, screens: g.screens.filter((s) => allowed.includes(s)) })).filter((g) => g.screens.length > 0);
  const listed = new Set(groups.flatMap((g) => g.screens));
  const rest = allowed.filter((s) => !listed.has(s));
  return rest.length ? [...groups, { screens: rest }] : groups;
}

export function AppSidebar() {
  const t = useWords();
  const f = useFormat();
  const user = useCurrentUser();
  const stages = useStages();
  const location = useLocation();
  if (!user) return null;

  const status = (s: Screen): string | null => {
    if (!stages) return null;
    if (s === "arrived") return t(`status.${stages.arrived.status === "loaded" ? "loaded" : stages.arrived.status === "running" ? "running" : "attention"}`);
    if (s === "handover") return t(`status.${stages.handover.state}`);
    if (s === "signOff") return t(stages.handover.state === "signed" ? "status.signed" : stages.handover.state === "handedOver" || stages.handover.state === "opened" ? "status.signReady" : "status.signLocked");
    // The advisor's own state, not the finance lead's "Can hand over".
    if (s === "advisor") return t(`status.advisor.${stages.handover.state}`);
    return null;
  };

  const item = (s: Screen) => {
    const Icon = ICONS[s] ?? FileStack;
    const to = pathFor(s);
    const active = location.pathname === to || (s === "questions" && location.pathname.startsWith("/questions/"));
    const word = status(s);
    return (
      <SidebarMenuItem key={s}>
        <SidebarMenuButton asChild isActive={active} tooltip={t(`screens.${s}`)}>
          <NavLink to={to} aria-current={active ? "page" : undefined}>
            <Icon aria-hidden className="size-5" strokeWidth={1.75} />
            <span>{t(`screens.${s}`)}</span>
            {word && <span className="nav-status ml-auto text-[13px] font-normal text-muted-foreground group-data-[collapsible=icon]:hidden">{word}</span>}
          </NavLink>
        </SidebarMenuButton>
        {s === "questions" && stages && (
          <SidebarMenuBadge>
            <Badge variant="secondary" className="rounded-full tabular-nums">
              {f.count(stages.questions.open)}
            </Badge>
          </SidebarMenuBadge>
        )}
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <nav aria-label={t("nav.label")} className="flex flex-col">
          {navGroups(user.role).map((g, i) => (
            <SidebarGroup key={g.group ?? i} className="py-0">
              {g.group && <SidebarGroupLabel id={`nav-${g.group}`}>{t(`nav.group.${g.group}`)}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu aria-labelledby={g.group ? `nav-${g.group}` : undefined}>{g.screens.map(item)}</SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
