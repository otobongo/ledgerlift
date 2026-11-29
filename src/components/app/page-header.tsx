// The page template's header: title left, the page's primary action right, the status sentence below the title,
// then any short lines that belong with it. Pages stack it with their blocks in ".page-stack" (24 apart).
import { useEffect, useRef, type ReactNode } from "react";

export function PageHeader({
  title,
  level = 1,
  badge,
  actions,
  status,
  statusRole,
  children,
}: {
  title: ReactNode;
  /** 1 for the page's h1 (focused on arrival); 2 when the page's h1 lives further down (one open question). */
  level?: 1 | 2;
  badge?: ReactNode;
  actions?: ReactNode;
  status?: ReactNode;
  statusRole?: "status";
  children?: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (level === 1) ref.current?.focus();
  }, [level]);
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="page-header">
      <div className="page-header-row">
        <div className="page-header-title">
          <Heading ref={ref} tabIndex={level === 1 ? -1 : undefined} className="text-2xl leading-8 font-semibold tracking-[-0.01em] outline-none">
            {title}
          </Heading>
          {badge}
        </div>
        {actions && <div className="page-header-actions">{actions}</div>}
      </div>
      {status && (
        <p {...(statusRole ? { role: statusRole } : {})} className="page-header-status">
          {status}
        </p>
      )}
      {children}
    </div>
  );
}

/** An empty or not-yet state: a white card like every other state, the text column at most 448 px. */
export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="surface empty-state flex flex-col items-start gap-3">{children}</div>;
}
