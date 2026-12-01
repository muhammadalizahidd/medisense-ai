import type { IconProps } from "@phosphor-icons/react";

/**
 * The project's hollow-diamond AI mark, shaped to sit among the Phosphor icons. It is the only icon
 * in the apps that means AI, and it goes when the organisation switches AI off.
 */
export function AiGlyph({ size = "1em", weight, className, style }: IconProps) {
  const filled = weight === "fill";
  return (
    <svg
      data-ai-only
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path d="M8 1.75 14.25 8 8 14.25 1.75 8Z" fill={filled ? "currentColor" : "none"} />
      <path d="M8 5.6 10.4 8 8 10.4 5.6 8Z" className={filled ? "stroke-surface" : undefined} />
    </svg>
  );
}
