// O7: the role switch for the demo. Users come from config; clearly labelled as a demo.
import { useNavigate } from "react-router-dom";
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
              {u.name} <span className="text-muted-foreground">({config.roles[u.role]?.label})</span>
            </Label>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

/** The same switch, folded into the page header, for roles that have no sidebar to hold it. */
export function DemoUserMenu() {
  const t = useWords();
  return (
    <details className="group relative ml-auto text-sm">
      <summary className="cursor-pointer list-none rounded-md px-2 py-1 underline underline-offset-[3px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none">{t("app.switchUser")}</summary>
      <div className="absolute right-0 z-20 mt-2 w-72 rounded-lg border bg-popover p-3 text-popover-foreground shadow-md">
        <DemoUserSwitch compact />
      </div>
    </details>
  );
}
