/** Scrolls to the heading with this id and moves the focus there. False when there is none. */
export function showHeading(document: Document, id: string, behavior?: ScrollBehavior): boolean {
  const heading = document.getElementById(id);
  heading?.scrollIntoView(behavior && { behavior });
  heading?.focus({ preventScroll: true });
  return !!heading;
}
