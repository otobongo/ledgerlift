// Catches a render error in the routed screen, so one bad record cannot blank the app. The frame (sidebar, header)
// sits outside it and stays. "Try again" renders the screen once more; moving to another page resets it as well.
import { Component, type ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useWords } from "./data";

function Fallback({ reset }: { reset: () => void }) {
  const t = useWords();
  return (
    <Alert className="border-failed-edge bg-failed-surface text-failed" role="alert">
      <AlertTitle>{t("errors.boundaryTitle")}</AlertTitle>
      <AlertDescription className="text-failed">
        <p>{t("errors.boundaryBody")}</p>
        <Button className="mt-3" size="sm" variant="outline" onClick={reset}>
          {t("app.retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

interface Props {
  /** Changing this (the path) clears a caught error. */
  resetKey: string;
  children: ReactNode;
}

export class RouteBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? <Fallback reset={() => this.setState({ failed: false })} /> : this.props.children;
  }
}
