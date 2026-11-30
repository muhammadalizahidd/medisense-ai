import { cardSurface } from "./styles";
import { cn } from "@/lib/cn";

/* Placeholders at the real sizes, so nothing jumps when the data arrives. */

const bone = "animate-pulse bg-sunken motion-reduce:animate-none";

export function SkeletonHero() {
  return <div aria-hidden="true" className={cn("h-52 rounded-card", bone)} />;
}

export function SkeletonTiles() {
  return (
    <div aria-hidden="true" className="grid grid-cols-3 gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className={cn("h-28 rounded-card", bone)} />
      ))}
    </div>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className={cn("divide-y divide-border", cardSurface)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <div className={cn("size-10 flex-none rounded-control", bone)} />
          <div className="flex flex-1 flex-col gap-2">
            <div className={cn("h-4 w-2/3 rounded-tag", bone)} />
            <div className={cn("h-3 w-1/2 rounded-tag", bone)} />
          </div>
        </div>
      ))}
    </div>
  );
}
