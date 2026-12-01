import { cn } from "@/lib/cn";

/**
 * The Medisense mark: two leaves, as in the apps. Its colours are the brand's own (the brand-leaf
 * tokens), the same in every theme, so the logo never changes with the palette.
 */
export function MedisenseMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 28" aria-hidden="true" className={cn("h-7 w-8 flex-none", className)}>
      <path d="M1 3c9 0 15 5 15 13v9C7 25 1 18 1 9Z" className="fill-brand-leaf" />
      <path d="M31 6c-8 0-13 4-13 11v8c8-1 13-7 13-14Z" className="fill-brand-leaf-2" />
    </svg>
  );
}
