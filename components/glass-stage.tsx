import type { CSSProperties, ReactNode } from "react"

/** Van con el fondo de la app. Sin verde ni amarillo: detrás del vidrio oscuro se ensucian y tapan el texto. */
const COLORS = ["#0a84ff", "#ff6b3d", "#5e5ce6", "#ff375f", "#32ade6", "#bf5af2"]

/** Esmerilado de las tarjetas que van sobre el GlassStage (0 a 1): suficiente para leer texto chico. */
export const STAGE_FROST = 0.8

/** Difumina las filas en los dos costados. */
const FADE: CSSProperties = {
  maskImage: "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)",
  WebkitMaskImage: "linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)",
}

/** Dos mitades iguales que se corren exactamente una mitad: el loop no se nota. Se frena con reduced motion. */
function PillRow({ shift, seconds, reverse = false }: { shift: number; seconds: number; reverse?: boolean }) {
  const pills = [...COLORS, ...COLORS].map((_, i) => COLORS[(i + shift) % COLORS.length])
  return (
    <div
      data-glass-marquee
      className="flex w-max"
      style={
        {
          "--glass-marquee-duration": `${seconds}s`,
          animationDirection: reverse ? "reverse" : undefined,
        } as CSSProperties
      }
    >
      {[0, 1].map((half) => (
        <div key={half} className="flex gap-3 pr-3">
          {pills.map((color, i) => (
            <span key={i} className="h-11 w-24 shrink-0 rounded-full" style={{ background: color }} />
          ))}
        </div>
      ))}
    </div>
  )
}

/**
 * Cabecera de pantalla: filas de color en movimiento para que las GlassCard de encima tengan algo que doblar.
 * Las tarjetas de adentro van con `live`, porque el fondo se mueve. Una sola por pantalla.
 */
export function GlassStage({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`relative flex min-h-[228px] flex-col justify-center py-9 ${className}`}>
      <div
        aria-hidden
        className="absolute inset-0 flex flex-col justify-center gap-3 overflow-hidden"
        style={FADE}
      >
        <PillRow shift={0} seconds={44} />
        <PillRow shift={3} seconds={56} reverse />
        <PillRow shift={1} seconds={50} />
        <PillRow shift={4} seconds={62} reverse />
      </div>
      <div className="relative">{children}</div>
    </section>
  )
}
