"use client"

import { useRef, type ReactNode } from "react"
import { GlassTabBar } from "@/components/liquid-glass/glass-tab-bar"
import { useI18n, type TranslationKey } from "@/lib/i18n"
import { SettingsIcon, type SettingsIconHandle } from "@/components/ui/settings-icon"
import { TrendingIcon, type TrendingIconHandle } from "@/components/ui/trending-icon"
import { BananaIcon, type BananaIconHandle } from "@/components/ui/banana-icon"
import { BicepsFlexedIcon, type BicepsFlexedIconHandle } from "@/components/ui/biceps-icon"

interface BottomNavProps {
  activeTab: string
  onTabChange: (tab: string) => void
  hidden?: boolean
}

const tabs = [
  { id: "analytics", labelKey: "nav.analytics" },
  { id: "training", labelKey: "nav.training" },
  { id: "meals", labelKey: "nav.meals" },
  { id: "settings", labelKey: "nav.settings" },
] as const satisfies readonly { id: string; labelKey: TranslationKey }[]

type TabId = (typeof tabs)[number]["id"]

export function BottomNav({ activeTab, onTabChange, hidden = false }: BottomNavProps) {
  const { t } = useI18n()
  const trendingRef = useRef<TrendingIconHandle>(null)
  const bicepsRef = useRef<BicepsFlexedIconHandle>(null)
  const bananaRef = useRef<BananaIconHandle>(null)
  const settingsRef = useRef<SettingsIconHandle>(null)
  const animationLocks = useRef<Record<string, number | undefined>>({})

  const runTabAnimation = (tabId: string) => {
    const now = window.performance.now()
    const lockedUntil = animationLocks.current[tabId] ?? 0
    if (now < lockedUntil) return

    animationLocks.current[tabId] = now + 700
    if (tabId === "analytics") trendingRef.current?.startAnimation()
    if (tabId === "training") bicepsRef.current?.startAnimation()
    if (tabId === "meals") bananaRef.current?.startAnimation()
    if (tabId === "settings") settingsRef.current?.resetAndAnimate()
  }

  const handleTabChange = (tabId: string) => {
    if (tabId === activeTab) return
    onTabChange(tabId)
    runTabAnimation(tabId)
  }

  const icons: Record<TabId, ReactNode> = {
    analytics: <TrendingIcon ref={trendingRef} size={28} />,
    training: <BicepsFlexedIcon ref={bicepsRef} size={28} />,
    meals: <BananaIcon ref={bananaRef} size={28} />,
    settings: <SettingsIcon ref={settingsRef} size={28} />,
  }

  return (
    <nav
      aria-label="Main navigation"
      className="fixed bottom-3 left-0 right-0 z-50 flex justify-center px-3 transition-all duration-300 ease-out"
      style={{
        transform: hidden ? "translateY(calc(100% + 40px))" : "translateY(0)",
        opacity: hidden ? 0 : 1,
      }}
    >
      <GlassTabBar
        aria-label="Main navigation"
        value={activeTab as TabId}
        onValueChange={handleTabChange}
        items={tabs.map(({ id, labelKey }) => ({ value: id, label: t(labelKey), icon: icons[id] }))}
        // Solo íconos: el nombre queda para lectores de pantalla. El tamaño 0 evita que la lente lo dibuje.
        className="[--tab-bar-accent:var(--foreground)] [&_[role=tab]>span:last-child]:sr-only [&_[role=tab]>span:last-child]:text-[0px]"
      />
    </nav>
  )
}
