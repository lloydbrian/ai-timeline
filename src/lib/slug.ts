/**
 * The slug rule of the approved design (reference/design/lineage-hero.js):
 * lower case, every run of characters other than a-z and 0-9 becomes "-",
 * and no "-" at either end. "InstructGPT / RLHF" becomes "instructgpt-rlhf".
 *
 * A milestone's slug is fixed when it is first published (ADR-003), so a later
 * rename keeps the old slug: compare slugs, never re-derive them from names.
 */
export function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** A slug as stored in the data: kebab-case, lower-case letters and digits. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
