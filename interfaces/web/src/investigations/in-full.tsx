import { Reading } from "@friction/design-system";

// About what fits in the top bar beside its trail.
const fitsInBar = 80;

/** Repeats a page's name that is too long for the top bar, which cuts it off. */
export const InFull = ({ name }: { name: string }) =>
  name.length > fitsInBar && (
    <Reading>
      <p>{name}</p>
    </Reading>
  );
