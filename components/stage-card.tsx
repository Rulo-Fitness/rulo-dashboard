import type { HTMLAttributes } from "react"

/**
 * Tarjeta de vidrio para ir sobre GlassStage. Usa el desenfoque nativo del navegador (GPU):
 * la GlassCard `live` de la librería redibuja la página en cada cuadro y en el celular traba todo.
 */
export function StageCard({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`stage-glass rounded-[28px] ${className}`} {...props} />
}
