"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { motion } from "motion/react"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { GlassStage, STAGE_FROST } from "@/components/glass-stage"
import { GlassCard } from "@/components/liquid-glass/glass-card"
import { useI18n } from "@/lib/i18n"
import { useAuth } from "@/lib/auth-context"
import { useSubscription } from "@/lib/hooks/use-subscription"
import { useCurrentPlan } from "@/lib/hooks/use-current-plan"
import { displayPlanName } from "@/lib/plans"
import { MEALS_ENABLED } from "@/lib/constants"
import {
  getProfile,
  saveProfile,
  clearAllData,
  type UserProfile,
} from "@/lib/storage"
import {
  User,
  Ruler,
  Weight,
  Calendar,
  Target,
  Beef,
  Wheat,
  Droplets,
  Trash2,
  Sun,
  Moon,
  Monitor,
  Languages,
  LogOut,
  HelpCircle,
  ChevronRight,
  Check,
  Trophy,
  Lock,
  Crown,
  Share,
  X,
  Download,
  Copy,
} from "lucide-react"
import { AppSignature } from "@/components/app-signature"
import { fetchAllWorkoutLogs } from "@/lib/api"
import { sessionsToCsv, downloadCsv, copyToClipboard } from "@/lib/export"

const WHATSAPP_RULO_URL = "https://wa.me/5492236660910"

type SettingsPicker = "language" | "theme" | null
type ProfileFieldKey =
  | "name"
  | "age"
  | "weight"
  | "height"
  | "calorieGoal"
  | "proteinGoal"
  | "carbsGoal"
  | "fatGoal"
  | null

function isIOS(): boolean {
  if (typeof navigator === "undefined") return false
  return /iPhone|iPad|iPod/i.test(navigator.userAgent)
}

// ── Pulse 2 style helpers ─────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground text-[13px] font-semibold tracking-wide pl-5 pt-3 pb-1 select-none">
      {children}
    </p>
  )
}

function SettingsGroup({ children }: { children: React.ReactNode }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : [children]
  return (
    <div className="rounded-[32px] overflow-hidden glass-panel">
      {items.map((child, i) => (
        <div key={i}>
          {i > 0 && <div className="ml-[76px] mr-5 h-px bg-border" />}
          {child}
        </div>
      ))}
    </div>
  )
}

function DrawnCheck() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path className="animate-check-draw" d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function IconBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-secondary">
      {children}
    </div>
  )
}

function SettingsRow({
  icon,
  label,
  value,
  chevron = false,
  destructive = false,
  onClick,
  children,
}: {
  icon: React.ReactNode
  label: string
  value?: string
  chevron?: boolean
  destructive?: boolean
  onClick?: () => void
  children?: React.ReactNode
}) {
  const Tag = onClick ? "button" : ("div" as "div")
  return (
    <Tag
      type={onClick ? "button" : undefined}
      className={`flex w-full items-center gap-4 px-5 min-h-[56px] py-3 text-left transition-colors active:bg-secondary/60 ${destructive ? "active:bg-destructive/10" : ""}`}
      onClick={onClick}
    >
      <IconBox>{icon}</IconBox>
      <span className="flex-1 text-[15px] text-foreground">
        {label}
      </span>
      {children}
      {value && (
        <span className="text-[13px] text-muted-foreground">{value}</span>
      )}
      {chevron && (
        <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0" />
      )}
    </Tag>
  )
}

function FieldRow({
  icon,
  label,
  value,
  onClick,
  disabled,
}: {
  icon: React.ReactNode
  label: string
  value: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center gap-4 px-5 min-h-[56px] py-3 text-left transition-colors active:bg-secondary/60 ${disabled ? "opacity-50 pointer-events-none" : ""}`}
    >
      <IconBox>{icon}</IconBox>
      <span className="min-w-0 flex-1 truncate text-[15px] leading-tight text-foreground">{label}</span>
      <div className="ml-auto min-w-[44px] max-w-[112px] shrink text-right">
        <span className="block w-full truncate text-[15px] text-muted-foreground">
          {value}
        </span>
      </div>
      <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0" />
    </button>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export function ProfileView({
  onOverlayChange,
  onOpenSubscription,
  onOpenRecap,
  recapOpen,
  recapSource,
}: {
  onOverlayChange?: (open: boolean) => void
  onOpenSubscription: () => void
  onOpenRecap: () => void
  recapOpen: boolean
  recapSource: "analytics" | "settings" | null
}) {
  const router = useRouter()
  const { user, logout, deleteAccount } = useAuth()
  const { isActive: subActive } = useSubscription()
  const normalizedPlan = user?.current_plan?.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  const hasBestia = normalizedPlan === "bestia" || normalizedPlan === "free_trial" || normalizedPlan === "prueba gratis"
  const { t, locale, setLocale } = useI18n()
  const { theme, setTheme, resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [profile, setProfile] = useState<UserProfile>({
    name: "",
    age: 0,
    sex: "male",
    weight: 0,
    height: 0,
    activityLevel: "moderate",
    goal: "maintain",
    weeklyRateKg: 0.25,
    calorieGoal: 2000,
    proteinGoal: 150,
    carbsGoal: 250,
    fatGoal: 65,
  })
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [openPicker, setOpenPicker] = useState<SettingsPicker>(null)
  const [openField, setOpenField] = useState<ProfileFieldKey>(null)
  const [fieldValue, setFieldValue] = useState("")
  const [openInstall, setOpenInstall] = useState(false)
  const [deleteError, setDeleteError] = useState("")
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [showExportSheet, setShowExportSheet] = useState(false)
  const [exportCsv, setExportCsv] = useState<string | null>(null)
  const [exportLoading, setExportLoading] = useState(false)
  const [exportEmpty, setExportEmpty] = useState(false)
  const [exportDone, setExportDone] = useState<"" | "copied" | "downloaded">("")

  function openExportSheet() {
    setShowExportSheet(true)
    setExportDone("")
    setExportEmpty(false)
    if (exportCsv !== null) return // ya cargado
    void loadExportData()
  }

  async function loadExportData() {
    if (!user?.id) {
      setExportEmpty(true)
      return
    }
    setExportLoading(true)
    try {
      const sessions = await fetchAllWorkoutLogs(user.id)
      if (sessions.length === 0) {
        setExportEmpty(true)
        return
      }
      setExportCsv(sessionsToCsv(sessions))
    } catch (err) {
      console.error("[ProfileView] export error:", err)
      setExportEmpty(true)
    } finally {
      setExportLoading(false)
    }
  }

  async function handleExportCopy() {
    if (!exportCsv) return
    await copyToClipboard(exportCsv)
    setExportDone("copied")
  }

  function handleExportDownload() {
    if (!exportCsv) return
    const today = new Date().toLocaleDateString("en-CA") // YYYY-MM-DD
    downloadCsv(`rulo-entrenos-${today}.csv`, exportCsv)
    setExportDone("downloaded")
  }

  useEffect(() => {
    setMounted(true)
    setProfile(getProfile())
  }, [])

  useEffect(() => {
    onOverlayChange?.(Boolean(openPicker || openField || openInstall || showClearConfirm || showLogoutConfirm || showExportSheet))
  }, [onOverlayChange, openPicker, openField, openInstall, showClearConfirm, showLogoutConfirm, showExportSheet])

  function getFieldLabel(field: Exclude<ProfileFieldKey, null>) {
    if (field === "name") return t("profile.name")
    if (field === "age") return t("profile.age")
    if (field === "weight") return `${t("profile.weight")} (${t("unit.kg")})`
    if (field === "height") return `${t("profile.height")} (${t("unit.cm")})`
    if (field === "calorieGoal") return `${t("macro.calories")} (${t("unit.kcal")})`
    if (field === "proteinGoal") return `${t("macro.protein")} (${t("unit.g")})`
    if (field === "carbsGoal") return `${t("macro.carbs")} (${t("unit.g")})`
    return `${t("macro.fat")} (${t("unit.g")})`
  }

  function openFieldEditor(field: Exclude<ProfileFieldKey, null>) {
    const value = profile[field]
    setOpenField(field)
    setFieldValue(typeof value === "string" ? value : String(value || ""))
  }

  function handleFieldSave() {
    if (!openField) return

    if (openField === "name") {
      const nextValue = fieldValue.trim()
      updateField("name", nextValue)
      saveProfile({ ...profile, name: nextValue })
    } else {
      const parsed = Number(fieldValue)
      if (Number.isNaN(parsed)) return
      updateField(openField, parsed as UserProfile[typeof openField])
      saveProfile({ ...profile, [openField]: parsed })
    }

    setOpenField(null)
    setFieldValue("")
  }

  function handleLogout() {
    logout()
    router.replace("/sign-in")
  }

  async function handleDeleteAccount() {
    if (deletingAccount) return

    setDeletingAccount(true)
    setDeleteError("")
    const result = await deleteAccount()

    if (!result.ok) {
      setDeleteError(result.error ?? t("gift.error"))
      setDeletingAccount(false)
      return
    }

    clearAllData()
    router.replace("/sign-in")
  }

  function updateField<K extends keyof UserProfile>(key: K, value: UserProfile[K]) {
    setProfile((prev) => ({ ...prev, [key]: value }))
  }

  const currentThemeLabel =
    !mounted ? "" : theme === "dark" ? t("settings.dark") : theme === "light" ? t("settings.light") : t("settings.system")

  const currentLangLabel = locale === "es" ? t("settings.spanish") : t("settings.english")

  const themeOptions = [
    { id: "light" as const, label: t("settings.light"), icon: Sun },
    { id: "dark" as const, label: t("settings.dark"), icon: Moon },
    { id: "system" as const, label: t("settings.system"), icon: Monitor },
  ]
  const languageOptions = [
    { id: "es" as const, label: t("settings.spanish"), flag: "🇦🇷" },
    { id: "en" as const, label: t("settings.english"), flag: "🇺🇸" },
  ]

  const supportEmail = "rulofitness.ai@gmail.com"
  const supportSubject = encodeURIComponent("Rulo AI - Soporte")
  const supportMailto = `mailto:${supportEmail}?subject=${supportSubject}`
  const recapMorphEnabled = recapSource === "settings" || (recapOpen && recapSource === "settings")
  const hasActiveAccess = Boolean(user?.subscription_active_until && new Date(user.subscription_active_until) > new Date())
  const { planName } = useCurrentPlan(user?.id, user?.current_plan)
  const rawCurrentPlan = user?.current_plan?.trim().toLowerCase()
  const showChatWithRulo = true
  const subscriptionStatusLabel = hasActiveAccess && planName
    ? displayPlanName(planName, t)
    : hasActiveAccess && user?.trial_used
      ? t("subscription.trialName")
      : hasActiveAccess
        ? t("subscription.statusActive")
        : user?.trial_used
          ? t("subscription.statusExpired")
          : t("subscription.statusAvailable")

  return (
    <div className="flex flex-col gap-4 pb-10 px-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t("nav.settings")}
        </h1>
      </div>

      <GlassStage className="-mx-6 px-6">
        <GlassCard
          live
          tintAmount={STAGE_FROST}
          role="button"
          tabIndex={0}
          onClick={onOpenSubscription}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return
            e.preventDefault()
            onOpenSubscription()
          }}
          className="flex cursor-pointer items-center gap-4 px-5 py-5 text-left"
        >
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-secondary">
          <User className="h-6 w-6" strokeWidth={2.2} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-3 inline-flex items-center gap-2">
            <Crown className="h-3.5 w-3.5 text-[#D4A017]" strokeWidth={2.2} />
            <span className="text-[12px] font-medium">{subscriptionStatusLabel}</span>
          </div>
          <p className="truncate text-[18px] font-bold tracking-tight">
            {profile.name || user?.name || t("profile.yourProfile")}
          </p>
          {user?.phone && (
            <p className="mt-1 truncate text-[13px] opacity-90">{user.phone}</p>
          )}
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 opacity-50" />
        </GlassCard>
      </GlassStage>

      {showChatWithRulo && (
        <Link
          href={WHATSAPP_RULO_URL}
          target="_blank"
          rel="noreferrer"
          className="group flex items-center gap-4 rounded-[24px] border border-border px-5 py-4 text-left glass-panel transition-colors active:bg-secondary/60"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-secondary">
            <img src="/whatsapp-outline.webp" alt="" className="h-6 w-6 shrink-0 object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              WhatsApp
            </p>
            <p className="mt-0.5 truncate text-[15px] font-semibold text-foreground">{t("nav.chatRulo")}</p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      )}

      {/* ── Preferences ── */}
      <SectionLabel>{t("settings.preferences")}</SectionLabel>
      <div>
        <SettingsGroup>
          {/* Language row */}
          <SettingsRow
            icon={<Languages className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={t("settings.language")}
            value={currentLangLabel}
            chevron
            onClick={() => setOpenPicker("language")}
          />

          {/* Theme row */}
          <SettingsRow
            icon={
              mounted && resolvedTheme === "dark"
                ? <Moon className="h-5 w-5 text-foreground" strokeWidth={2.2} />
                : <Sun className="h-5 w-5 text-foreground" strokeWidth={2.2} />
            }
            label={t("settings.theme")}
            value={currentThemeLabel}
            chevron
            onClick={() => setOpenPicker("theme")}
          />


          <button
            type="button"
            onClick={onOpenRecap}
            className="relative isolate flex w-full items-center gap-4 overflow-hidden px-5 min-h-[56px] py-3 text-left transition-colors active:bg-secondary/60"
          >
            {recapMorphEnabled ? (
              <>
                <motion.div
                  layoutId="training-recap-shell"
                  className="absolute inset-0 bg-[linear-gradient(135deg,#1f2937_0%,#0f172a_42%,#111827_100%)] opacity-[0.14]"
                  transition={{
                    type: "spring",
                    stiffness: 230,
                    damping: 28,
                    mass: 1,
                  }}
                />
                <motion.div
                  layoutId="training-recap-glow"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.16),transparent_35%)] opacity-60"
                  transition={{
                    type: "spring",
                    stiffness: 230,
                    damping: 28,
                    mass: 1,
                  }}
                  aria-hidden
                />
              </>
            ) : null}
            <div className="relative z-10 flex w-full items-center gap-4">
              <IconBox>
                {hasBestia ? <Trophy className="h-5 w-5 text-foreground" strokeWidth={2.2} /> : <Lock className="h-5 w-5 text-muted-foreground" strokeWidth={2.2} />}
              </IconBox>
              <span className="min-w-0 flex-1 truncate text-[15px] text-foreground">{t("analytics.recapMockCta")}</span>
              {hasBestia && (
                <span className="shrink-0 rounded-full bg-foreground px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-background">
                  {t("gate.recapComingSoonTitle")}
                </span>
              )}
              <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0" />
            </div>
          </button>
        </SettingsGroup>
      </div>

      {/* ── Personal info ── */}
      {MEALS_ENABLED && (
      <>
      <SectionLabel>{t("profile.personalInfo")}</SectionLabel>
      <div>
        <SettingsGroup>
          <FieldRow
            icon={<User className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={t("profile.name")}
            value={profile.name || t("profile.yourName")}
            onClick={() => openFieldEditor("name")}
            disabled={!subActive}
          />
          <FieldRow
            icon={<Calendar className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={t("profile.age")}
            value={profile.age === 0 ? "25" : profile.age.toString()}
            onClick={() => openFieldEditor("age")}
            disabled={!subActive}
          />
          <FieldRow
            icon={<Weight className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={`${t("profile.weight")} (${t("unit.kg")})`}
            value={profile.weight === 0 ? "70" : profile.weight.toString()}
            onClick={() => openFieldEditor("weight")}
            disabled={!subActive}
          />
          <FieldRow
            icon={<Ruler className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={`${t("profile.height")} (${t("unit.cm")})`}
            value={profile.height === 0 ? "175" : profile.height.toString()}
            onClick={() => openFieldEditor("height")}
            disabled={!subActive}
          />
        </SettingsGroup>
      </div>

      {/* ── Daily goals ── */}
      <SectionLabel>{t("profile.dailyGoals")}</SectionLabel>
      <div>
        <SettingsGroup>
          <FieldRow
            icon={<Target className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={`${t("macro.calories")} (${t("unit.kcal")})`}
            value={profile.calorieGoal.toString()}
            onClick={() => openFieldEditor("calorieGoal")}
            disabled={!subActive}
          />
          <FieldRow
            icon={<Beef className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={`${t("macro.protein")} (${t("unit.g")})`}
            value={profile.proteinGoal.toString()}
            onClick={() => openFieldEditor("proteinGoal")}
            disabled={!subActive}
          />
          <FieldRow
            icon={<Wheat className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={`${t("macro.carbs")} (${t("unit.g")})`}
            value={profile.carbsGoal.toString()}
            onClick={() => openFieldEditor("carbsGoal")}
            disabled={!subActive}
          />
          <FieldRow
            icon={<Droplets className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={`${t("macro.fat")} (${t("unit.g")})`}
            value={profile.fatGoal.toString()}
            onClick={() => openFieldEditor("fatGoal")}
            disabled={!subActive}
          />
        </SettingsGroup>
      </div>
      </>
      )}

      <SectionLabel>{t("settings.data")}</SectionLabel>
      <div>
        <SettingsGroup>
          <SettingsRow
            icon={<Download className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={t("export.title")}
            chevron
            onClick={openExportSheet}
          />
        </SettingsGroup>
      </div>

      <SectionLabel>{t("settings.account")}</SectionLabel>
      <div>
        <SettingsGroup>
          <a
            href={supportMailto}
            className="flex items-center gap-4 px-5 min-h-[56px] py-3 active:bg-secondary/60 transition-colors"
          >
            <IconBox>
              <HelpCircle className="h-5 w-5 text-foreground" strokeWidth={2.2} />
            </IconBox>
            <span className="flex-1 text-[15px] text-foreground">{t("settings.contactSupport")}</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0" />
          </a>

          <SettingsRow
            icon={<LogOut className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={t("profile.logout")}
            destructive
            onClick={() => setShowLogoutConfirm(true)}
          />

          <SettingsRow
            icon={<Trash2 className="h-5 w-5 text-foreground" strokeWidth={2.2} />}
            label={t("profile.clearAllData")}
            destructive
            onClick={() => setShowClearConfirm(true)}
          />
        </SettingsGroup>
      </div>

      <AppSignature className="pt-6" />

      <div
        className="fixed inset-0 z-50 flex flex-col justify-end"
        style={{
          pointerEvents: showExportSheet ? "auto" : "none",
          visibility: showExportSheet ? "visible" : "hidden",
        }}
        aria-hidden={!showExportSheet}
      >
        <div
          className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
          style={{ opacity: showExportSheet ? 1 : 0 }}
          onClick={() => setShowExportSheet(false)}
          aria-hidden
        />
        <div
          className="relative mx-auto flex w-full max-w-md max-h-[85dvh] flex-col rounded-t-[32px] bg-card shadow-xl transition-transform duration-300 ease-out"
          style={{ transform: showExportSheet ? "translateY(0)" : "translateY(100%)" }}
        >
          <header className="flex shrink-0 items-center justify-between px-6 py-5">
            <div>
              <h2 className="text-xl font-bold text-foreground">{t("export.title")}</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowExportSheet(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95"
              aria-label={t("profile.cancel")}
            >
              <X className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-6 pb-8">
            <p className="text-[14px] text-center text-muted-foreground">
              {t("export.sheetDesc")}
            </p>

            {exportLoading && (
              <p className="mt-6 text-center text-[14px] text-muted-foreground">
                {t("export.exporting")}
              </p>
            )}

            {!exportLoading && exportEmpty && (
              <p className="mt-6 text-center text-[14px] text-muted-foreground">
                {t("export.empty")}
              </p>
            )}

            {!exportLoading && !exportEmpty && exportCsv && (
              <>
                <div className="mt-6 flex gap-3">
                  <button
                    type="button"
                    onClick={handleExportCopy}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full bg-secondary py-3 text-[15px] font-bold text-foreground active:opacity-75"
                  >
                    {exportDone === "copied" ? (
                      <>
                        <DrawnCheck />
                        {t("export.copied")}
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" strokeWidth={2.2} />
                        {t("export.copy")}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportDownload}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full bg-primary py-3 text-[15px] font-bold text-primary-foreground active:opacity-75"
                  >
                    {exportDone === "downloaded" ? (
                      <>
                        <DrawnCheck />
                        {t("export.downloaded")}
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" strokeWidth={2.2} />
                        {t("export.download")}
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div
        className="fixed inset-0 z-50 flex flex-col justify-end"
        style={{
          pointerEvents: showLogoutConfirm ? "auto" : "none",
          visibility: showLogoutConfirm ? "visible" : "hidden",
        }}
        aria-hidden={!showLogoutConfirm}
      >
        <div
          className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
          style={{ opacity: showLogoutConfirm ? 1 : 0 }}
          onClick={() => setShowLogoutConfirm(false)}
          aria-hidden
        />
        <div
          className="relative mx-auto flex w-full max-w-md max-h-[85dvh] flex-col rounded-t-[32px] bg-card shadow-xl transition-transform duration-300 ease-out"
          style={{ transform: showLogoutConfirm ? "translateY(0)" : "translateY(100%)" }}
        >
          <header className="flex shrink-0 items-center justify-between px-6 py-5">
            <div>
              <h2 className="text-xl font-bold text-foreground">{t("profile.logout")}</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowLogoutConfirm(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95"
              aria-label={t("profile.cancel")}
            >
              <X className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-6 pb-8">
            <p className="text-[14px] text-center text-muted-foreground">
              {t("profile.logoutConfirm")}
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 rounded-2xl bg-secondary py-3 text-[15px] font-bold text-foreground active:opacity-75"
              >
                {t("profile.cancel")}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 rounded-2xl bg-destructive py-3 text-[15px] font-bold text-white active:opacity-75"
              >
                {t("profile.confirmLogout")}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        className="fixed inset-0 z-50 flex flex-col justify-end"
        style={{
          pointerEvents: showClearConfirm ? "auto" : "none",
          visibility: showClearConfirm ? "visible" : "hidden",
        }}
        aria-hidden={!showClearConfirm}
      >
        <div
          className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
          style={{ opacity: showClearConfirm ? 1 : 0 }}
          onClick={() => setShowClearConfirm(false)}
          aria-hidden
        />
        <div
          className="relative mx-auto flex w-full max-w-md max-h-[85dvh] flex-col rounded-t-[32px] bg-card shadow-xl transition-transform duration-300 ease-out"
          style={{ transform: showClearConfirm ? "translateY(0)" : "translateY(100%)" }}
        >
          <header className="flex shrink-0 items-center justify-between px-6 py-5">
            <div>
              <h2 className="text-xl font-bold text-foreground">{t("profile.clearAllData")}</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowClearConfirm(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95"
              aria-label={t("profile.cancel")}
            >
              <X className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-6 pb-8">
            <p className="text-[14px] text-center text-muted-foreground">
              {t("profile.clearConfirm")}
            </p>
            {deleteError && (
              <p className="mt-4 text-center text-[13px] text-destructive">
                {deleteError}
              </p>
            )}
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowClearConfirm(false)
                  setDeleteError("")
                }}
                disabled={deletingAccount}
                className="flex-1 rounded-2xl bg-secondary py-3 text-[15px] font-bold text-foreground active:opacity-75"
              >
                {t("profile.cancel")}
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deletingAccount}
                className="flex-1 rounded-2xl bg-destructive py-3 text-[15px] font-bold text-white active:opacity-75"
              >
                {deletingAccount ? `${t("profile.confirmDelete")}...` : t("profile.confirmDelete")}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        className="fixed inset-0 z-50 flex flex-col justify-end"
        style={{
          pointerEvents: openField ? "auto" : "none",
          visibility: openField ? "visible" : "hidden",
        }}
        aria-hidden={!openField}
      >
        <div
          className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
          style={{ opacity: openField ? 1 : 0 }}
          onClick={() => setOpenField(null)}
          aria-hidden
        />
        <div
          className="relative mx-auto flex w-full max-w-md max-h-[85dvh] flex-col rounded-t-[32px] bg-card shadow-xl transition-transform duration-300 ease-out"
          style={{ transform: openField ? "translateY(0)" : "translateY(100%)" }}
        >
          <header className="flex shrink-0 items-center justify-between px-6 py-5">
            <div>
              <h2 className="text-xl font-bold text-foreground">
                {openField ? getFieldLabel(openField) : ""}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setOpenField(null)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95"
              aria-label={t("profile.cancel")}
            >
              <X className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-6 pb-8">
            <div className="mx-auto w-full max-w-xs">
              <input
                type={openField === "name" ? "text" : "number"}
                inputMode={openField === "name" ? "text" : "decimal"}
                value={fieldValue}
                onChange={(e) => setFieldValue(e.target.value)}
                placeholder={openField === "name" ? t("profile.yourName") : ""}
                className="h-12 w-full rounded-2xl bg-secondary px-4 text-center text-base text-foreground outline-none placeholder:text-muted-foreground/40"
                autoFocus
              />
              <button
                type="button"
                onClick={handleFieldSave}
                className="mt-10 flex h-12 w-full items-center justify-center rounded-full bg-secondary px-4 text-[15px] font-semibold text-foreground transition-colors active:scale-[0.99] active:opacity-85"
              >
                {t("profile.saveProfile")}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Settings Picker Panel ── */}
      <div
        className="fixed inset-0 z-50 flex flex-col justify-end"
        style={{
          pointerEvents: openPicker ? "auto" : "none",
          visibility: openPicker ? "visible" : "hidden",
        }}
        aria-hidden={!openPicker}
      >
        <div
          className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
          style={{ opacity: openPicker ? 1 : 0 }}
          onClick={() => setOpenPicker(null)}
          aria-hidden
        />
        <div
          className="relative mx-auto flex w-full max-w-md max-h-[85dvh] flex-col rounded-t-[32px] bg-card shadow-xl transition-transform duration-300 ease-out"
          style={{ transform: openPicker ? "translateY(0)" : "translateY(100%)" }}
        >
          <header className="flex shrink-0 items-center justify-between px-6 py-5">
            <div>
              <h2 className="text-xl font-bold text-foreground">
                {openPicker === "language" ? t("settings.language") : t("settings.theme")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {openPicker === "language" ? currentLangLabel : currentThemeLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpenPicker(null)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95"
              aria-label={t("profile.cancel")}
            >
              <X className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-6 pb-8">
            <div className="overflow-hidden">
              {openPicker === "language" &&
                languageOptions.map((opt, i) => (
                  <div key={opt.id}>
                    {i > 0 && <div className="ml-[68px] mr-5 h-px bg-border" />}
                    <button
                      type="button"
                      onClick={() => {
                        setLocale(opt.id)
                        setOpenPicker(null)
                      }}
                      className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors active:bg-secondary/60"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card text-[20px]">
                        <span aria-hidden>{opt.flag}</span>
                      </div>
                      <span className="flex-1 text-[15px] text-foreground">{opt.label}</span>
                      {locale === opt.id && <Check className="h-5 w-5 text-foreground shrink-0" strokeWidth={2.2} />}
                    </button>
                  </div>
                ))}

              {openPicker === "theme" &&
                themeOptions.map((opt, i) => (
                  <div key={opt.id}>
                    {i > 0 && <div className="ml-[68px] mr-5 h-px bg-border" />}
                    <button
                      type="button"
                      onClick={() => {
                        setTheme(opt.id)
                        setOpenPicker(null)
                      }}
                      className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors active:bg-secondary/60"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card">
                        <opt.icon className="h-5 w-5 text-foreground" />
                      </div>
                      <span className="flex-1 text-[15px] text-foreground">{opt.label}</span>
                      {mounted && theme === opt.id && <Check className="h-5 w-5 text-foreground shrink-0" strokeWidth={2.2} />}
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Install App Panel ── */}
      <div
        className="fixed inset-0 z-50 flex flex-col justify-end"
        style={{
          pointerEvents: openInstall ? "auto" : "none",
          visibility: openInstall ? "visible" : "hidden",
        }}
        aria-hidden={!openInstall}
      >
        <div
          className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
          style={{ opacity: openInstall ? 1 : 0 }}
          onClick={() => setOpenInstall(false)}
          aria-hidden
        />
        <div
          className="relative mx-auto flex w-full max-w-md max-h-[85dvh] flex-col rounded-t-[32px] bg-card shadow-xl transition-transform duration-300 ease-out"
          style={{ transform: openInstall ? "translateY(0)" : "translateY(100%)" }}
        >
          <header className="flex shrink-0 items-center justify-between px-6 py-5">
            <div>
              <h2 className="text-xl font-bold text-foreground">{t("dashboard.boxInstall")}</h2>
              <p className="mt-1 max-w-[240px] text-sm leading-5 text-muted-foreground">
                {t("install.subtitle")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpenInstall(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-foreground active:scale-95"
              aria-label={t("profile.cancel")}
            >
              <X className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-6 pb-8">
            <ol className="mx-auto w-full max-w-[320px] overflow-hidden text-sm text-foreground">
              {isIOS() ? (
                <>
                  <li className="flex items-start gap-3 py-4">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground text-xs font-bold">1</span>
                    <div className="min-w-0 flex flex-1 items-center justify-between gap-3">
                      <p className="font-semibold text-foreground">{t("install.iosStep1")}</p>
                      <span className="inline-flex h-9 min-w-9 items-center justify-center rounded-full bg-secondary px-3 text-sm font-semibold text-foreground">
                        ...
                      </span>
                    </div>
                  </li>
                  <div className="h-px bg-border" />
                  <li className="flex items-start gap-3 py-4">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground text-xs font-bold">2</span>
                    <div className="min-w-0 flex flex-1 items-center justify-between gap-3">
                      <p className="font-semibold text-foreground">{t("install.iosStep2")}</p>
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
                        <Share className="h-4 w-4 text-muted-foreground" />
                      </span>
                    </div>
                  </li>
                  <div className="h-px bg-border" />
                  <li className="flex items-start gap-3 py-4">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground text-xs font-bold">3</span>
                    <div className="min-w-0 flex flex-1 items-center justify-between gap-3">
                      <p className="font-semibold text-foreground">{t("install.iosStep3")}</p>
                      <span className="inline-flex items-center justify-center gap-2 rounded-full bg-secondary/80 px-3 py-2 text-sm font-semibold text-muted-foreground">
                        <span className="inline-flex items-center justify-center px-0.5 text-[16px] leading-none text-muted-foreground">
                          +
                        </span>
                        {t("install.addToHomeLabel")}
                      </span>
                    </div>
                  </li>
                  <div className="h-px bg-border" />
                  <li className="flex items-start gap-3 py-4">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground text-xs font-bold">4</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">{t("install.iosStep4")}</p>
                    </div>
                  </li>
                </>
              ) : (
                <>
                  <li className="flex items-start gap-3 py-4">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground text-xs font-bold">1</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">{t("install.androidStep1")}</p>
                    </div>
                  </li>
                  <div className="h-px bg-border" />
                  <li className="flex items-start gap-3 py-4">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground text-xs font-bold">2</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">{t("install.androidStep2")}</p>
                    </div>
                  </li>
                </>
              )}
            </ol>
          </div>
        </div>
      </div>
    </div>
  )
}
