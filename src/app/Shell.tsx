// The frame around every screen: skip link, sidebar (when the role has more than one destination),
// header with SidebarTrigger and Breadcrumb, main landmark, and the S4 trace sheet.
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { AppSidebar, navScreens } from "@/components/app/app-sidebar";
import { TraceSheet } from "@/components/app/trace-sheet";
import { DemoUserMenu } from "@/components/app/demo-user-switch";
import { useConfig, useCurrentUser, useLoadState, useWords } from "./data";
import { pathFor } from "./routes";
import { word, type Screen } from "@/domain/config";

/** Shows a skeleton while loading and a plain error when the API is unreachable. */
export function RequireReady({ children }: { children: React.ReactNode }) {
  const { state, reload, words } = useLoadState();
  if (state.status === "loading")
    return (
      <div className="flex flex-col gap-4 p-8" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full max-w-3xl" />
      </div>
    );
  if (state.status === "error") {
    // Words come from config; when config itself could not load there are none, so the error stays wordless
    // apart from the HTTP code, which keeps all user-facing language in config.
    const w = (key: string, fallback: string) => (words ? word(words, key) : fallback);
    return (
      <div className="p-8" role="alert">
        <h1 className="text-2xl font-semibold">{w("app.errorTitle", "!")}</h1>
        {words && <p className="mt-2 text-muted-foreground">{w("app.errorBody", "")}</p>}
        <Button className="mt-4" onClick={reload} aria-label={w("app.retry", "Retry")}>
          {w("app.retry", "↻")}
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}

/** Route guard: no user goes to sign-in; a screen outside the role's list goes to the role's landing. */
export function RequireScreen({ screen, children }: { screen: Screen; children: React.ReactNode }) {
  const user = useCurrentUser();
  if (!user) return <Navigate to={pathFor("signIn")} replace />;
  if (!user.role.screens.includes(screen)) {
    const landing = user.user.landing ?? user.role.landing;
    return <Navigate to={pathFor(landing)} replace />;
  }
  return <>{children}</>;
}

function MissingFiles() {
  const { missing } = useLoadState();
  const t = useWords();
  if (!missing.length) return null;
  return (
    <Alert className="mb-6 border-failed-edge bg-failed-surface text-failed">
      <AlertTitle>{t("status.failed")}</AlertTitle>
      <AlertDescription>{missing.map((m) => m.file ?? m.key).join(", ")}</AlertDescription>
    </Alert>
  );
}

export function Shell() {
  const config = useConfig();
  const t = useWords();
  const user = useCurrentUser();
  const location = useLocation();
  const withSidebar = !!user && navScreens(user.role.screens).length > 1;
  const crumb = location.pathname.split("/")[1] || "";
  const screenWord: Record<string, string> = { arrived: "arrived", questions: "questions", handover: "handover", "sign-off": "signOff", versions: "signed", advisor: "advisor", overview: "overview" };

  const content = (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2">
        {t("app.skipToContent")}
      </a>
      <header className="flex h-14 items-center gap-2 border-b px-4">
        {withSidebar && <SidebarTrigger />}
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              {withSidebar ? <span>{config.company.name}</span> : <Link to={pathFor("signIn")}>{config.company.name}</Link>}
            </BreadcrumbItem>
            {screenWord[crumb] && (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{t(`screens.${screenWord[crumb]}`)}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            )}
          </BreadcrumbList>
        </Breadcrumb>
        {!withSidebar && user && <DemoUserMenu />}
      </header>
      <main id="main" className="flex-1 p-4 md:p-6 xl:p-8">
        <div className="page">
          <MissingFiles />
          <Outlet />
        </div>
      </main>
      <TraceSheet />
    </>
  );

  return (
    <TooltipProvider>
      {withSidebar ? (
        <SidebarProvider>
          <AppSidebar />
          <SidebarInset>{content}</SidebarInset>
        </SidebarProvider>
      ) : (
        <div className="app-canvas flex min-h-svh flex-col">{content}</div>
      )}
      <Toaster />
    </TooltipProvider>
  );
}
