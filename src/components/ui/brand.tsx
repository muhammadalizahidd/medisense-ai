import { cn } from "@/lib/cn";

/** The Medisense logo's "M" mark, as a picture (public/brand). Its colours never follow the theme. */
export function MedisenseMark({ className }: { className?: string }) {
  return (
    // A fixed brand picture: next/image would add nothing for a 20 KB local file.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/medisense-mark.png"
      alt=""
      aria-hidden="true"
      width={194}
      height={146}
      className={cn("h-7 w-auto flex-none object-contain", className)}
    />
  );
}

/** The full Medisense logo: the "M" mark over the MEDISENSE wordmark. */
export function MedisenseLogo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/medisense-logo.png"
      alt="Medisense"
      width={289}
      height={191}
      className={cn("h-16 w-auto flex-none object-contain", className)}
    />
  );
}
