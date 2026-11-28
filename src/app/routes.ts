// One route per screen (design brief section 3). S4 is not a route: ?trace=<ref> opens it on any route.
import type { Screen } from "@/domain/config";

export const SCREEN_PATH: Record<Screen, string> = {
  signIn: "/",
  arrived: "/arrived",
  questions: "/questions",
  question: "/questions/:id",
  handover: "/handover",
  signOff: "/sign-off",
  signed: "/versions/:n",
  advisor: "/advisor",
  overview: "/overview",
};

/** Brief screen codes, for placeholders and the screens README. */
export const SCREEN_CODE: Record<Screen, string> = {
  signIn: "S0",
  arrived: "S1",
  questions: "S2",
  question: "S3",
  handover: "S5",
  signOff: "S6",
  signed: "S7",
  advisor: "S8",
  overview: "S9",
};

/** Screens that appear in the sidebar, in role.screens order. */
export const NAV_SCREENS: Screen[] = ["arrived", "questions", "handover", "signOff", "advisor", "overview"];

export function pathFor(screen: Screen, params: { id?: string; n?: string | number } = {}): string {
  return SCREEN_PATH[screen].replace(":id", encodeURIComponent(params.id ?? "")).replace(":n", String(params.n ?? "1"));
}

export const TRACE_PARAM = "trace";
