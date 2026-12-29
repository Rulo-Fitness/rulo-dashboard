"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Banana, BicepsFlexed, Settings, TrendingUp } from "lucide-react"
import { GlassTabBar } from "@/components/liquid-glass/glass-tab-bar"
import { MEALS_ENABLED } from "@/lib/constants"
import { useI18n, type TranslationKey } from "@/lib/i18n"

interface BottomNavProps {
  activeTab: string
  onTabChange: (tab: string) => void
  hidden?: boolean
}

const tabs = [
  { id: "analytics", labelKey: "nav.analytics", icon: <TrendingUp /> },
  { id: "training", labelKey: "nav.training", icon: <BicepsFlexed /> },
  { id: "meals", labelKey: "nav.meals", icon: <Banana /> },
  { id: "settings", labelKey: "nav.settings", icon: <Settings /> },
] as const satisfies readonly { id: string; labelKey: TranslationKey; icon: ReactNode }[]

// Comidas aparece recién cuando la función esté habilitada.
const visibleTabs = tabs.filter(({ id }) => id !== "meals" || MEALS_ENABLED)

type TabId = (typeof tabs)[number]["id"]

// Montar una pantalla ocupa el hilo principal, el mismo que mueve la lente: si pasan a la vez, la lente
// se traba a mitad de camino. Por eso la barra responde en el momento y la pantalla cambia al llegar la lente.
const LENS_TRAVEL_MS = 240

/** Menos sombra interna, que de día ensucia el blanco; de noche tira al azul del fondo en vez del negro por defecto. */
const NAV_GLASS = { inner: 0.25, bevel: 0.6, dark: { tint: 0.3, tintColor: "#4a5690" } }

export function BottomNav({ activeTab, onTabChange, hidden = false }: BottomNavProps) {
  const { t } = useI18n()
  const [selectedTab, setSelectedTab] = useState(activeTab)
  const pendingChange = useRef<number | undefined>(undefined)

  // La pantalla también puede cambiar desde afuera de la barra.
  useEffect(() => {
    window.clearTimeout(pendingChange.current)
    setSelectedTab(activeTab)
  }, [activeTab])
  useEffect(() => () => window.clearTimeout(pendingChange.current), [])

  const selectTab = (tab: string) => {
    if (tab === selectedTab) return
    window.clearTimeout(pendingChange.current)
    setSelectedTab(tab)
    if (tab === activeTab) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    pendingChange.current = window.setTimeout(() => onTabChange(tab), still ? 0 : LENS_TRAVEL_MS)
  }

  return (
    // Se esconde en su lugar, sin deslizarse fuera de la pantalla: si algo fijo toca el borde de abajo,
    // Safari (iOS 26) pinta una franja lisa detrás de su barra en vez de dejar ver el contenido.
    <nav
      aria-label="Main navigation"
      className="fixed bottom-5 left-0 right-0 z-50 flex justify-center px-3 transition-[opacity,scale,visibility] duration-250 ease-out"
      style={{
        opacity: hidden ? 0 : 1,
        scale: hidden ? "0.94" : "1",
        visibility: hidden ? "hidden" : "visible",
      }}
    >
      <GlassTabBar
        aria-label="Main navigation"
        // Más transparente que el vidrio por defecto, con el desenfoque justo para que los íconos se lean.
        surface="liquid"
        lens="frosted"
        tint={0.42}
        blur={7}
        optics={NAV_GLASS}
        value={selectedTab as TabId}
        onValueChange={selectTab}
        items={visibleTabs.map(({ id, labelKey, icon }) => ({ value: id, label: t(labelKey), icon }))}
        // Solo íconos: el nombre queda para lectores de pantalla. El tamaño 0 evita que la lente lo dibuje.
        style={{ width: visibleTabs.length * 104 }}
        className="[&_[role=tablist]]:h-[70px] [&_[role=tab]>span:first-child]:size-8 [--tab-bar-accent:var(--foreground)] [&_[role=tab]>span:last-child]:sr-only [&_[role=tab]>span:last-child]:text-[0px]"
      />
    </nav>
  )
}
