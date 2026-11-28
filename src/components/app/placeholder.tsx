// Placeholder for a screen not built yet. Gives every route its h1, page title and focus on arrival.
import { useEffect, useRef, type ReactNode } from "react";
import { useConfig, useWords } from "@/app/data";
import { SCREEN_CODE } from "@/app/routes";
import type { Screen } from "@/domain/config";

export function usePageTitle(screen: Screen) {
  const t = useWords();
  const config = useConfig();
  useEffect(() => {
    document.title = `${t(`screens.${screen}`)} · ${config.company.name}`;
  }, [screen, t, config]);
}

export function PageHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1} className="text-2xl leading-8 font-semibold tracking-[-0.01em] outline-none">
      {children}
    </h1>
  );
}

export function Placeholder({ screen }: { screen: Screen }) {
  const t = useWords();
  usePageTitle(screen);
  return (
    <div className="flex max-w-[65ch] flex-col gap-2">
      <PageHeading>{t(`screens.${screen}`)}</PageHeading>
      <p className="text-muted-foreground">
        <span className="font-mono text-[13px]">{SCREEN_CODE[screen]}</span> {t("app.placeholder")}
      </p>
    </div>
  );
}
