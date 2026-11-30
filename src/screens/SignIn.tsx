// S0 Start page: what this is, who is looking, what each person does here. The demo stands in for sign-in (decision
// O7). Users, role labels, purposes and landing screens come from config. No customer figures: nobody is signed in yet.
import { ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { usePageTitle } from "@/components/app/placeholder";
import { PageHeader } from "@/components/app/page-header";
import { useConfig, useCurrentUser, useSetUser, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { landingFor, type CustomerConfig } from "@/domain/config";
import { Notice, SectionHeading } from "@/components/screens/s0-s4/shared";

export default function SignInScreen() {
  const config = useConfig();
  const t = useWords();
  const current = useCurrentUser();
  const setUser = useSetUser();
  const navigate = useNavigate();
  usePageTitle("signIn");
  const full = config as unknown as CustomerConfig;
  const enter = (userId: string) => {
    setUser(userId);
    const l = landingFor(full, userId);
    navigate(l === "signed" ? pathFor("signed", { n: 1 }) : pathFor(l));
  };
  return (
    <div className="page-stack">
      <PageHeader title={t("s0.title")}>
        <p className="page-header-meta">{t("s0.intro")}</p>
      </PageHeader>

      {config.users.length === 0 ? (
        <Notice tone="attention">{t("s0.noUsers")}</Notice>
      ) : (
        <section className="surface flex flex-col gap-4" aria-labelledby="s0-who">
          <SectionHeading id="s0-who">{t("s0.who")}</SectionHeading>
          <ul className="flex flex-col divide-y border-y">
            {config.users.map((u) => {
              const role = config.roles[u.role];
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    aria-current={current?.user.id === u.id ? "true" : undefined}
                    onClick={() => enter(u.id)}
                    className="grid min-h-16 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 rounded-sm px-3 py-4 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-[current]:bg-accent md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]"
                  >
                    <span className="col-span-2 flex flex-col md:col-span-1">
                      <span className="text-base font-semibold">{role?.label ?? u.role}</span>
                      <span className="text-sm text-muted-foreground">{u.name}</span>
                    </span>
                    <span className="col-span-2 max-w-[56ch] md:col-span-1">{role?.purpose}</span>
                    <span className="col-span-2 flex items-center gap-1 text-sm font-medium text-primary md:col-span-1">
                      {t("s0.opens", { screen: t(`screens.${landingFor(full, u.id)}`) })}
                      <ChevronRight aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="max-w-[72ch] text-sm text-muted-foreground">
            {current && `${t("s0.signedInAs", { name: current.user.name, role: current.role.label })} `}
            {t("s0.demo")}
          </p>
        </section>
      )}
    </div>
  );
}
