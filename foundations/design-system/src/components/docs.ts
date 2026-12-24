/**
 * For a story open over the page from the start, such as a dialog: on a docs
 * page it gets a frame of its own, as tall as given, rather than cover the
 * page. Play functions don't run there, so the story renders its state.
 */
export function framed(height: string) {
  return { docs: { story: { inline: false, height } } };
}
