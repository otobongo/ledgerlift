import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppDataProvider } from "./data";
import { RequireReady, RequireScreen, Shell } from "./Shell";
import { SCREEN_PATH } from "./routes";
import SignIn from "@/screens/SignIn";
import Arrived from "@/screens/Arrived";
import Questions from "@/screens/Questions";
import Question from "@/screens/Question";
import Handover from "@/screens/Handover";
import SignOff from "@/screens/SignOff";
import Signed from "@/screens/Signed";
import Advisor from "@/screens/Advisor";
import Overview from "@/screens/Overview";
import type { Screen } from "@/domain/config";

const SCREENS: [Screen, () => React.JSX.Element][] = [
  ["arrived", Arrived],
  ["questions", Questions],
  ["question", Question],
  ["handover", Handover],
  ["signOff", SignOff],
  ["signed", Signed],
  ["advisor", Advisor],
  ["overview", Overview],
];

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path={SCREEN_PATH.signIn} element={<SignIn />} />
        {SCREENS.map(([screen, Component]) => (
          <Route
            key={screen}
            path={SCREEN_PATH[screen]}
            element={
              <RequireScreen screen={screen}>
                <Component />
              </RequireScreen>
            }
          />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AppDataProvider>
      <BrowserRouter>
        <RequireReady>
          <AppRoutes />
        </RequireReady>
      </BrowserRouter>
    </AppDataProvider>
  );
}
