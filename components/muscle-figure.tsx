import { BODY_MAP, type BodyView } from "@/lib/body-map"

type Focus = { match: RegExp; view: BodyView; muscles: string[] }

/** Qué zona del cuerpo se muestra y qué músculos se marcan según el nombre del día. Gana el primero que coincide. */
const FOCUS: Focus[] = [
  { match: /push|empuje|pecho|chest|hombro|shoulder/i, view: "front", muscles: ["chest", "deltoids", "triceps"] },
  { match: /pull|tir[oó]n|espalda|back/i, view: "back", muscles: ["trapezius", "upper-back", "lower-back"] },
  {
    match: /leg|pierna|gl[uú]teo|lower|inferior/i,
    view: "legs",
    muscles: ["quadriceps", "adductors", "calves", "tibialis"],
  },
  { match: /b[ií]cep|brazo|arm/i, view: "front", muscles: ["biceps", "triceps", "forearm"] },
  { match: /core|abs|abdom/i, view: "front", muscles: ["abs", "obliques"] },
]
/** Cuerpo completo, cardio o un nombre propio. */
const WHOLE_BODY: Omit<Focus, "match"> = {
  view: "front",
  muscles: ["chest", "deltoids", "triceps", "biceps", "abs", "obliques", "trapezius"],
}

/** La zona del cuerpo que se entrena ese día, con sus músculos marcados. Decorativa: los colores los pone .day-card. */
export function MuscleFigure({ day }: { day: string }) {
  const { view, muscles } = FOCUS.find(({ match }) => match.test(day)) ?? WHOLE_BODY
  const { viewBox, parts } = BODY_MAP[view]
  return (
    <svg aria-hidden viewBox={viewBox} preserveAspectRatio="xMidYMin slice">
      {Object.entries(parts).map(([muscle, path]) => (
        <path key={muscle} d={path} data-on={muscles.includes(muscle) || undefined} />
      ))}
    </svg>
  )
}
