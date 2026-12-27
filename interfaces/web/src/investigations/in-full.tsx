import { Heading, Reading } from "@friction/design-system";
import { useSyncExternalStore } from "react";

const pageName = () => document.querySelector("h1");

function onResize(listener: () => void) {
  const observer = new ResizeObserver(listener);
  const name = pageName();
  if (name) observer.observe(name);
  return () => observer.disconnect();
}

function isCutOff() {
  const name = pageName();
  return name !== null && name.scrollWidth > name.clientWidth;
}

// The server can't measure. About this much fits in the top bar of a wide window.
const fitsInBar = 80;

// More than this would fill the page if it were as large as a title.
const fitsATitle = 160;

/** Repeats a page's name as its title where the top bar cuts it off, so that it can be read. */
export function InFull({ name }: { name: string }) {
  const isNeeded = useSyncExternalStore(onResize, isCutOff, () => name.length > fitsInBar);
  return (
    isNeeded && (
      <Reading>
        <Heading level={2} size={name.length > fitsATitle ? 16 : 20} role="presentation">
          {name}
        </Heading>
      </Reading>
    )
  );
}
