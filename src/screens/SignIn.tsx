// S0 Sign in, role switch for the demo (decision O7). The S0 builder may restyle; keep DemoUserSwitch.
import { DemoUserSwitch } from "@/components/app/demo-user-switch";
import { PageHeading, usePageTitle } from "@/components/app/placeholder";
import { useConfig, useWords } from "@/app/data";

export default function SignInScreen() {
  const config = useConfig();
  const t = useWords();
  usePageTitle("signIn");
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 pt-16">
      <div>
        <p className="text-sm text-muted-foreground">{config.company.name}</p>
        <PageHeading>{t("screens.signIn")}</PageHeading>
      </div>
      <DemoUserSwitch />
    </div>
  );
}
