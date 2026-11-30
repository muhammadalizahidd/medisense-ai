import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The body of a screen, and the only owner of its gutter and the space between sections. */
export function AppPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-8 px-4 pt-2 pb-6", className)}>{children}</div>;
}
