/** The id of a heading, made as GitHub does, so that a link to it works in both places. */
export function headingId(text: string, used: Set<string>): string {
  const slug = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 _-]/g, '')
    .replace(/ /g, '-');
  let id = slug;
  for (let n = 2; used.has(id); n++) {
    id = `${slug}-${n}`;
  }
  used.add(id);
  return id;
}
