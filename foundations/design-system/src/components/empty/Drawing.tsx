import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** The situations a view can be empty in, each with its own drawing. */
export type Situation = "nothingYet" | "noResults" | "failure" | "notFound";

// Lines take the drawing's color. `data-faint` lines and `data-fill` and
// `data-sunken` faces take theirs from the recipe, so a drawing follows the
// theme and forced colors.
const line = {
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

// Dashes draw what isn't there.
const dashed = { strokeDasharray: "3 3" } as const;

function Faint({ d }: { d: string }) {
  return <path d={d} {...line} data-faint="" fill="none" />;
}

/** Cards stacked like the things to come, the front one marked with the view's icon. */
function NothingYet({ icon: Glyph }: { icon?: LucideIcon | undefined }) {
  return (
    <>
      <rect x="30" y="10" width="50" height="58" rx="5" {...line} data-sunken="" />
      <rect x="23" y="17" width="50" height="58" rx="5" {...line} data-sunken="" />
      <rect x="16" y="24" width="50" height="60" rx="5" {...line} data-fill="" />
      {Glyph ? (
        // Lucide draws on 24 units, so this stroke matches the drawing's.
        <Glyph x="25" y="33" width="20" height="20" strokeWidth={1.8} color="currentColor" />
      ) : (
        <Faint d="M27 38h20" />
      )}
      <Faint d="M27 66h26" />
      <Faint d="M27 73h17" />
    </>
  );
}

/** The things a filter would show, dashed, behind a funnel. */
function NoResults() {
  return (
    <>
      <rect x="26" y="12" width="50" height="58" rx="5" {...line} {...dashed} data-fill="" />
      <rect x="18" y="20" width="50" height="58" rx="5" {...line} {...dashed} data-fill="" />
      <Faint d="M28 36h26" />
      <Faint d="M28 44h18" />
      <path d="M44 52h40l-14 16v12l-12 6V68Z" {...line} data-fill="" />
    </>
  );
}

/** A window that couldn't show its content, marked as an error. */
function Failure() {
  return (
    <>
      <rect x="10" y="14" width="70" height="56" rx="5" {...line} data-fill="" />
      <path d="M10 26h70" {...line} />
      {[17, 22, 27].map((x) => (
        <circle key={x} cx={x} cy="20" r="1.4" fill="currentColor" />
      ))}
      <Faint d="M22 38h30" />
      <Faint d="M22 46h40" />
      <Faint d="M22 54h22" />
      <circle cx="78" cy="70" r="12" {...line} data-fill="" data-accent="" />
      <path d="M73.5 65.5l9 9M82.5 65.5l-9 9" {...line} data-accent="" />
    </>
  );
}

/** A page that isn't there, dashed, under a magnifying glass. */
function NotFound() {
  return (
    <>
      <path
        d="M20 10h32l16 16v56a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4Z"
        {...line}
        {...dashed}
        data-fill=""
      />
      <path d="M52 10v12a4 4 0 0 0 4 4h12" {...line} {...dashed} fill="none" />
      <circle cx="56" cy="58" r="14" {...line} data-fill="" />
      <path d="M66 68l12 12" {...line} />
    </>
  );
}

interface Picture {
  Lines: (props: { icon?: LucideIcon | undefined }) => ReactNode;
  // Moves the lines so they start at the leading edge, where the words
  // beneath start, and end at the bottom, a stroke's half from each.
  offset: [x: number, y: number];
}

const drawings: Record<Situation, Picture> = {
  nothingYet: { Lines: NothingYet, offset: [-15.25, 11.25] },
  noResults: { Lines: NoResults, offset: [-17.25, 9.25] },
  failure: { Lines: Failure, offset: [-9.25, 13.25] },
  notFound: { Lines: NotFound, offset: [-15.25, 9.25] },
};

/** A line drawing of the situation a whole view is empty in. Decorative. */
export function Drawing({
  situation,
  icon,
  className,
}: {
  situation: Situation;
  icon?: LucideIcon | undefined;
  className: string;
}) {
  const { Lines, offset } = drawings[situation];
  return (
    <svg aria-hidden="true" viewBox="0 0 96 96" fill="none" className={className}>
      <g transform={`translate(${offset.join(" ")})`}>
        <Lines icon={icon} />
      </g>
    </svg>
  );
}
