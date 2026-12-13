// Slugs for public shop URLs (/shop/:slug on the Store).
// Rules: lowercase a-z, 0-9 and single hyphens, no leading/trailing hyphen, max 60 characters.
// A slug is generated once and then stays stable (renaming a shop must not break links people already shared).
export const SLUG_MAX = 60;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(input: unknown): string {
  const s = String(input ?? '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '');
  return s || 'shop';
}

export const isValidSlug = (s: unknown): s is string =>
  typeof s === 'string' && s.length > 0 && s.length <= 80 && SLUG_RE.test(s);

/** Picks a free slug for `name`: base, base-2, base-3 ... */
export async function uniqueSlug(name: string, isTaken: (slug: string) => Promise<boolean>): Promise<string> {
  const base = slugify(name);
  if (!(await isTaken(base))) return base;
  for (let n = 2; n < 1000; n++) {
    const suffix = `-${n}`;
    const candidate = base.slice(0, SLUG_MAX - suffix.length).replace(/-+$/g, '') + suffix;
    if (!(await isTaken(candidate))) return candidate;
  }
  return `${base.slice(0, 40)}-${Date.now().toString(36)}`;
}
