// O7: the role switch for the demo. Users come from config; clearly labelled as a demo.
import { useNavigate } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useConfig, useCurrentUser, useSetUser, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { landingFor, type CustomerConfig } from "@/domain/config";

export function DemoUserSwitch({ compact = false }: { compact?: boolean }) {
  const config = useConfig();
  const t = useWords();
  const current = useCurrentUser();
  const setUser = useSetUser();
  const navigate = useNavigate();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-xs font-medium text-muted-foreground">{t("app.demoSwitch")}</legend>
      {!compact && <p className="text-sm text-muted-foreground">{t("app.demoSwitchHint")}</p>}
      <RadioGroup
        value={current?.user.id ?? ""}
        onValueChange={(id) => {
          setUser(id);
          const landing = landingFor(config as CustomerConfig, id);
          navigate(landing === "signed" ? pathFor("signed", { n: 1 }) : pathFor(landing));
        }}
      >
        {config.users.map((u) => (
          <div key={u.id} className="flex items-center gap-2">
            <RadioGroupItem id={`user-${u.id}`} value={u.id} />
            <Label htmlFor={`user-${u.id}`} className="font-normal">
              {u.name}
              <span className="text-muted-foreground">, {config.roles[u.role]?.label}</span>
            </Label>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

/** The one role switch, top right in the app bar on every page and for every role: the current user and role on
 *  one pill; it opens the list of demo users. Before anyone is picked it says "Switch user". */
export function RoleSwitch() {
  const config = useConfig();
  const t = useWords();
  const current = useCurrentUser();
  const setUser = useSetUser();
  const navigate = useNavigate();
  if (config.users.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="role-switch transition-colors"
        aria-label={current ? `${t("app.signedInAs", { name: current.user.name })}, ${current.role.label}. ${t("app.switchUser")}` : t("app.switchUser")}
      >
        {current ? (
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="truncate font-medium">{current.user.name}</span>
            <span className="truncate text-muted-foreground">{current.role.label}</span>
          </span>
        ) : (
          <span className="font-medium">{t("app.switchUser")}</span>
        )}
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-72">
        <DropdownMenuLabel>{t("app.demoSwitch")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={current?.user.id ?? ""}
          onValueChange={(id) => {
            setUser(id);
            const landing = landingFor(config as CustomerConfig, id);
            navigate(landing === "signed" ? pathFor("signed", { n: 1 }) : pathFor(landing));
          }}
        >
          {config.users.map((u) => (
            <DropdownMenuRadioItem key={u.id} value={u.id}>
              <span className="flex flex-col leading-tight">
                <span>{u.name}</span>
                <span className="text-[13px] text-muted-foreground">{config.roles[u.role]?.label}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
