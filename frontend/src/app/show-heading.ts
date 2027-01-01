/** Scrolls to the heading with this id and moves the focus there. False when there is none. */
export function showHeading(document: Document, id: string): boolean {
  const heading = document.getElementById(id);
  heading?.scrollIntoView();
  heading?.focus({ preventScroll: true });
  return !!heading;
}
