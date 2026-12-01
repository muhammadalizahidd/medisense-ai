"use client";

/*
 * The old shared names, for screens that haven't been rebuilt yet. They add back the bottom margin
 * those screens space themselves with. Each goes once its last screen has moved to "./index".
 */
import type { ComponentProps } from "react";
import { AppCard as Card } from "./card";
import { DateTile as Tile } from "./date-tile";
import { AppEmpty as Empty } from "./empty";
import { AppFeatureCard as Feature } from "./feature-card";
import { AppLandingHeader, AppLargeTitle } from "./header";
import { AppHeroCard as Hero } from "./hero";
import { AppList, AppRow as Row } from "./list";
import { AppSection as Section } from "./section";
import { AppSheet as Sheet } from "./sheet";
import { AppStatTiles as Tiles } from "./stat-tiles";
import { cn } from "@/lib/cn";

export function AppHeader({
  variant = "plain",
  ...props
}: ComponentProps<typeof AppLandingHeader> & { variant?: "landing" | "plain" }) {
  return variant === "landing" ? <AppLandingHeader {...props} /> : <AppLargeTitle {...props} />;
}

export function AppCard({ className, ...props }: ComponentProps<typeof Card>) {
  return <Card {...props} className={cn("mb-3", className)} />;
}

export function AppSection(props: Omit<ComponentProps<typeof Section>, "children" | "className">) {
  return <Section {...props} className="mt-5 mb-2" />;
}

export function AppListCard({ className, ...props }: ComponentProps<typeof AppList>) {
  return <AppList {...props} className={cn("mb-3", className)} />;
}

export function AppRow(props: ComponentProps<typeof Row>) {
  return <Row titleLines={2} subtitleLines={2} {...props} />;
}

export function AppStatTiles(props: ComponentProps<typeof Tiles>) {
  return <Tiles {...props} className="mb-3" />;
}

export function AppFeatureCard(props: ComponentProps<typeof Feature>) {
  return <Feature {...props} className="mb-3" />;
}

export function AppHeroCard(props: ComponentProps<typeof Hero>) {
  return <Hero {...props} className="mb-3" />;
}

export function AppEmpty(props: ComponentProps<typeof Empty>) {
  return <Empty {...props} className="mb-3" />;
}

/** Existing sheets hold long records, so they keep the tall size until they become screens. */
export function AppSheet(props: ComponentProps<typeof Sheet>) {
  return <Sheet size="large" {...props} />;
}

export function DateTile({ iso, small }: { iso: string; small?: boolean }) {
  return <Tile iso={iso} size={small ? "sm" : "lg"} />;
}

/** The two buttons on a hero card, as class names, until screens use the hero button parts. */
export const heroIconButton =
  "flex size-11 flex-none cursor-pointer items-center justify-center rounded-full bg-on-accent/15 active:scale-95";
export const heroPillButton =
  "flex h-11 flex-none cursor-pointer items-center justify-center gap-1.5 rounded-full bg-surface px-4 text-small font-semibold text-accent active:scale-[0.98]";
