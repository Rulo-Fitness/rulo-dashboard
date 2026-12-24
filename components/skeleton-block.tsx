/** Hueco de carga. Va del mismo tamaño que el contenido que reemplaza, así nada se mueve al llegar los datos. */
export function SkeletonBlock({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-full bg-foreground/10 ${className}`} />
}

/** Lista de ejercicios cargando: mismas filas que la lista real. */
export function ExerciseListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-[32px] glass-panel" role="status" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i}>
          {i > 0 && <div className="ml-[76px] mr-5 h-px bg-border" />}
          <div className="flex min-h-[80px] items-center gap-4 px-5 py-4">
            <SkeletonBlock className="h-10 w-10 shrink-0 !rounded-md" />
            <div className="flex-1 space-y-2.5">
              <SkeletonBlock className={`h-4 ${["w-36", "w-28", "w-40", "w-32"][i % 4]}`} />
              <SkeletonBlock className="h-3 w-24" />
            </div>
            <SkeletonBlock className="h-6 w-12 shrink-0" />
          </div>
        </div>
      ))}
    </div>
  )
}
