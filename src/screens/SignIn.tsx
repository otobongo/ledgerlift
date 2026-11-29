// S0 Sign in, role switch for the demo (decision O7). Users, role labels and landing screens come from config.
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DemoUserSwitch } from "@/components/app/demo-user-switch";
import { usePageTitle } from "@/components/app/placeholder";
import { PageHeader } from "@/components/app/page-header";
import { useConfig, useCurrentUser, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { landingFor, type CustomerConfig } from "@/domain/config";
import { Notice, SectionHeading } from "@/components/screens/s0-s4/shared";

export default function SignInScreen() {
  const config = useConfig();
  const t = useWords();
  const current = useCurrentUser();
  usePageTitle("signIn");
  const full = config as unknown as CustomerConfig;
  const landingPath = (userId: string) => {
    const l = landingFor(full, userId);
    return l === "signed" ? pathFor("signed", { n: 1 }) : pathFor(l);
  };
  return (
    <div className="page-stack">
      <PageHeader title={t("screens.signIn")}>
        <p className="page-header-meta">{t("s0.intro")}</p>
      </PageHeader>

      {config.users.length === 0 ? (
        <Notice tone="attention">{t("s0.noUsers")}</Notice>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
          <section className="surface flex flex-col gap-4" aria-label={t("app.demoSwitch")}>
            <DemoUserSwitch />
            {current ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button asChild>
                  <Link to={landingPath(current.user.id)}>{t("actions.continue")}</Link>
                </Button>
                <p className="text-sm text-muted-foreground">{t("s0.signedInAs", { name: current.user.name, role: current.role.label, screen: t(`screens.${landingFor(full, current.user.id)}`) })}</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("s0.pick")}</p>
            )}
          </section>

          <section className="surface flex flex-col gap-4" aria-labelledby="s0-users">
            <SectionHeading id="s0-users">{t("s0.usersTitle")}</SectionHeading>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("s0.col.user")}</TableHead>
                  <TableHead>{t("s0.col.role")}</TableHead>
                  <TableHead>{t("s0.col.lands")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {config.users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>{u.name}</TableCell>
                    <TableCell>{config.roles[u.role]?.label ?? u.role}</TableCell>
                    <TableCell>{t(`screens.${landingFor(full, u.id)}`)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="text-sm text-muted-foreground">{t("s0.whoAndWhen")}</p>
          </section>
        </div>
      )}
    </div>
  );
}
