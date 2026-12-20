export const slugifyCategory = (value) => String(value ?? '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

export const isValidCategorySlug = (value) =>
  typeof value === 'string' &&
  value.length <= 120 &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

export const isSafeShowcaseImageUrl = (value) => {
  if (typeof value !== 'string' || value.length > 500) return false;
  if (value === '') return true;
  if (/^\/api\/category-landings\/media\/[a-f\d]{24}$/i.test(value)) return true;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};
