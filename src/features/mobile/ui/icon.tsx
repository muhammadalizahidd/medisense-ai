import type { IconProps } from "@phosphor-icons/react";
import { createElement, type ComponentType, type CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { icons, type IconName } from "../icons";

type OutsideIconProps = { className?: string; style?: CSSProperties; strokeWidth?: number };

/** An icon by its registry name. A component is still accepted while screens move over to names. */
export type IconRef = IconName | ComponentType<OutsideIconProps>;

/** Draws any icon in the apps. Decorative: the button or row around it carries the name. */
export function Glyph({
  icon,
  size = 20,
  weight,
  className,
}: {
  icon: IconRef;
  size?: number;
  weight?: IconProps["weight"];
  className?: string;
}) {
  const classes = cn("flex-none", className);
  if (typeof icon === "string")
    return createElement(icons[icon], {
      size,
      weight,
      className: classes,
      "aria-hidden": true,
    });
  return createElement(icon, {
    className: classes,
    style: { width: size, height: size },
    strokeWidth: weight === "bold" ? 2.25 : 1.75,
  });
}
