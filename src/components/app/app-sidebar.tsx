// shadcn Sidebar with each stage's live status (design brief section 3). Items come from the role's screens.
import { NavLink, useLocation } from "react-router-dom";
import { FileStack, ListChecks, Send, ClipboardCheck, LayoutDashboard, PenLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useConfig, useCurrentUser, useFormat, useStages, useWords } from "@/app/data";
import { NAV_SCREENS, pathFor } from "@/app/routes";
import type { Screen } from "@/domain/config";
import { DemoUserSwitch } from "./demo-user-switch";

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

export function AppSidebar() {
  const config = useConfig();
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

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <span className="truncate px-2 text-sm font-semibold" title={config.company.name}>
          {config.company.shortName ?? config.company.name}
        </span>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navScreens(user.role.screens).map((s) => {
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
                        {word && <span className="ml-auto text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">{word}</span>}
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
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="group-data-[collapsible=icon]:hidden">
        <p className="px-2 text-xs text-muted-foreground">
          {t("app.signedInAs", { name: user.user.name })} · {user.role.label}
        </p>
        <div className="px-2 pb-2">
          <DemoUserSwitch compact />
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
