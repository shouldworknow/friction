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

function Faint({ d, dashed = false }: { d: string; dashed?: boolean }) {
  return (
    <path d={d} {...line} data-faint="" fill="none" strokeDasharray={dashed ? "3 3" : undefined} />
  );
}

function Dots({ y }: { y: number }) {
  return [19, 24, 29].map((x) => <circle key={x} cx={x} cy={y} r="1.4" fill="currentColor" />);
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
      <rect
        x="26"
        y="12"
        width="50"
        height="58"
        rx="5"
        {...line}
        data-faint=""
        data-fill=""
        strokeDasharray="3 3"
      />
      <rect
        x="18"
        y="20"
        width="50"
        height="58"
        rx="5"
        {...line}
        data-faint=""
        data-fill=""
        strokeDasharray="3 3"
      />
      <Faint d="M28 36h26" />
      <Faint d="M28 44h18" />
      <path d="M44 52h40l-14 16v12l-12 6V68Z" {...line} data-fill="" />
    </>
  );
}

/** A window whose cable has come apart. */
function Failure() {
  return (
    <>
      <rect x="12" y="10" width="72" height="54" rx="5" {...line} data-fill="" />
      <path d="M12 22h72" {...line} />
      <Dots y={16} />
      <Faint d="M24 34h30" />
      <Faint d="M24 42h40" />
      <Faint d="M24 50h22" />
      <path d="M48 64v6M45 79v4M51 79v4" {...line} />
      <rect x="42" y="70" width="12" height="9" rx="2" {...line} data-sunken="" />
      <rect x="42" y="88" width="12" height="7" rx="2" {...line} data-sunken="" />
      <path d="M36 82l-4 1M60 82l4 1M37.5 86.5l-3.5 2M58.5 86.5l3.5 2" {...line} data-accent="" />
    </>
  );
}

/** A page that isn't there, under a magnifying glass. */
function NotFound() {
  return (
    <>
      <path
        d="M20 10h32l16 16v56a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4Z"
        {...line}
        data-faint=""
        data-fill=""
        strokeDasharray="3 3"
      />
      <Faint d="M52 10v12a4 4 0 0 0 4 4h12" dashed />
      <circle cx="56" cy="58" r="14" {...line} data-fill="" />
      <path d="M66 68l12 12" {...line} strokeWidth={3} />
      <Faint d="M50 58h12" />
    </>
  );
}

const drawings: Record<Situation, (props: { icon?: LucideIcon | undefined }) => ReactNode> = {
  nothingYet: NothingYet,
  noResults: NoResults,
  failure: Failure,
  notFound: NotFound,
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
  const Picture = drawings[situation];
  return (
    <svg aria-hidden="true" viewBox="0 0 96 96" fill="none" className={className}>
      <Picture icon={icon} />
    </svg>
  );
}
