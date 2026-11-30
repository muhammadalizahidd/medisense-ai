import type { ReactNode } from "react";

/** The top of a screen about one person: photo, name, a line of facts, status and actions. */
export function AppRecordHeader({
  avatar,
  name,
  meta,
  status,
  actions,
}: {
  avatar: ReactNode;
  name: string;
  meta?: ReactNode;
  status?: ReactNode;
  /** One main pill button and up to two round ones. */
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 px-4 pt-2 pb-4">
      <div className="flex items-center gap-4">
        {avatar}
        <div className="flex min-w-0 flex-col items-start gap-1">
          <h2 className="max-w-full type-app-large break-words text-ink-900">{name}</h2>
          {meta && <p className="text-body text-ink-500">{meta}</p>}
          {status}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
      <span aria-hidden="true" data-app-title-sentinel className="block h-px" />
    </header>
  );
}
