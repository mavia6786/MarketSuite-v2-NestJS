// Client-side form checks. They mirror the API's rules so people see the problem before submitting;
// the API still validates everything again (never trust the browser).
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^\+?[\d\s\-()]{7,20}$/;
const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwerty123', 'iloveyou1', 'admin123', 'letmein123', 'welcome123', 'pakistan123']);

export const isEmail = (v) => EMAIL_RE.test(String(v || '').trim());
export const isPhone = (v) => PHONE_RE.test(String(v || '').trim());

/** Same policy as the server: 8-128 chars, a letter and a number, not common, not the email name. */
export function passwordProblem(pw, email = '') {
  const p = String(pw || '');
  if (p.length < 8) return 'Password must be at least 8 characters.';
  if (p.length > 128) return 'Password must be at most 128 characters.';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'Password must contain at least one letter and one number.';
  if (COMMON.has(p.toLowerCase())) return 'That password is too common. Choose a less guessable one.';
  const local = String(email).split('@')[0].toLowerCase();
  if (local.length >= 4 && p.toLowerCase().includes(local)) return 'Password must not contain your email name.';
  return '';
}

/** Number field check. Returns an error text or ''. */
export function numberProblem(v, label, { min = 0, max = 100000000, required = true, integer = false } = {}) {
  if (v === '' || v === null || v === undefined) return required ? `${label} is required.` : '';
  const n = Number(v);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  if (integer && !Number.isInteger(n)) return `${label} must be a whole number.`;
  if (n < min) return `${label} must be at least ${min}.`;
  if (n > max) return `${label} must be at most ${max.toLocaleString()}.`;
  return '';
}

/**
 * Runs rules over a form: rules = { field: (value, form) => 'error' | '' }.
 * Returns { errors, ok, first } where `first` is the first message (for a banner).
 */
export function validateForm(form, rules) {
  const errors = {};
  for (const [field, rule] of Object.entries(rules)) {
    const msg = rule(form[field], form);
    if (msg) errors[field] = msg;
  }
  const list = Object.values(errors);
  return { errors, ok: list.length === 0, first: list[0] || '' };
}

export const required = (label, max = 200) => (v) => {
  const s = String(v ?? '').trim();
  if (!s) return `${label} is required.`;
  if (s.length > max) return `${label} must be at most ${max} characters.`;
  return '';
};
export const optionalEmail = (v) => (String(v || '').trim() && !isEmail(v) ? 'Enter a valid email address.' : '');
export const requiredEmail = (v) => (!String(v || '').trim() ? 'Email is required.' : !isEmail(v) ? 'Enter a valid email address.' : '');
export const optionalPhone = (v) => (String(v || '').trim() && !isPhone(v) ? 'Enter a valid phone number (e.g. 0300 1234567).' : '');
export const requiredPhone = (v) => (!String(v || '').trim() ? 'Phone number is required.' : !isPhone(v) ? 'Enter a valid phone number (e.g. 0300 1234567).' : '');
