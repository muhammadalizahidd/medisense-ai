import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** The apps' button: the shared one as a pill, at touch sizes (48, or 36 for a small one). */
export function AppButton({
  variant = "primary",
  size = "md",
  full,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size"> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "soft" | "soft-danger";
  size?: "md" | "sm";
  full?: boolean;
}) {
  return (
    <Button
      variant={variant}
      size={size}
      className={cn(
        "rounded-full!",
        size === "md" ? "h-12! px-5 text-app-body!" : "h-9! px-4",
        full && "w-full",
        className,
      )}
      {...props}
    />
  );
}
