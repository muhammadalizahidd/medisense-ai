"use client";

import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";

/** Controls inside a row keep their own click, so the row doesn't also open the record. */
const ownClick = "a, button, input, select, textarea, label, [role=button], [role=menuitem]";

/**
 * Lets a whole table row open its record with one click. The row's name stays a real link, so
 * keyboard, middle-click and screen readers keep working; this only widens the click target.
 * `data-row-link` also gives the row its hover bar in `.table-frame`.
 */
export function useRowLink() {
  const router = useRouter();
  return (href: string) => ({
    "data-row-link": "",
    onClick: (event: MouseEvent<HTMLTableRowElement>) => {
      if ((event.target as HTMLElement).closest(ownClick)) return;
      // Someone selecting text to copy it, such as a reference number.
      if (window.getSelection()?.toString()) return;
      if (event.metaKey || event.ctrlKey) {
        window.open(href, "_blank", "noopener");
        return;
      }
      router.push(href);
    },
  });
}
