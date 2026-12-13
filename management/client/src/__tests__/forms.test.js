import { describe, expect, it } from 'vitest';
import { isEmail, isPhone, passwordProblem, numberProblem, validateForm, required, requiredPhone, optionalEmail } from '../utils/validate';
import { dashboardRedirect } from '../layouts/dashboardGuard';
import { stockOfColor, imageOfColor, hasVariants, swatchOf } from '../utils/colors';
import { validateVariants, cleanVariants } from '../components/ColorVariantsEditor';

describe('form validation helpers (same rules as the API)', () => {
  it('checks emails and Pakistani phone numbers', () => {
    expect(isEmail('ali@shop.pk')).toBe(true);
    expect(isEmail('ali@')).toBe(false);
    expect(isPhone('0300 1234567')).toBe(true);
    expect(isPhone('+92-300-1234567')).toBe(true);
    expect(isPhone('12')).toBe(false);
    expect(isPhone('call me')).toBe(false);
  });

  it('applies the password policy', () => {
    expect(passwordProblem('short1')).toMatch(/8 characters/);
    expect(passwordProblem('onlyletters')).toMatch(/letter and one number/);
    expect(passwordProblem('password123')).toMatch(/too common/);
    expect(passwordProblem('aliraza2026', 'aliraza@x.pk')).toMatch(/email name/);
    expect(passwordProblem('Strong-Pass-2026')).toBe('');
  });

  it('checks numbers with limits', () => {
    expect(numberProblem('', 'Price')).toBe('Price is required.');
    expect(numberProblem('abc', 'Price')).toMatch(/must be a number/);
    expect(numberProblem(-1, 'Stock')).toMatch(/at least 0/);
    expect(numberProblem(2.5, 'Stock', { integer: true })).toMatch(/whole number/);
    expect(numberProblem(10, 'Stock')).toBe('');
  });

  it('collects every field error and the first message', () => {
    const v = validateForm({ name: '', phone: 'x', email: '' }, { name: required('Store name'), phone: requiredPhone, email: optionalEmail });
    expect(v.ok).toBe(false);
    expect(Object.keys(v.errors)).toEqual(['name', 'phone']);
    expect(v.first).toBe('Store name is required.');
    expect(validateForm({ name: 'Kicks', phone: '0300 1234567', email: '' }, { name: required('Store name'), phone: requiredPhone, email: optionalEmail }).ok).toBe(true);
  });
});

describe('dashboard guard (role / shop type routing)', () => {
  const shoes = { type: 'Shoes' };
  it('sends people to the right place', () => {
    expect(dashboardRedirect({ isAuthenticated: false }, 'Shoes')).toBe('/login');
    expect(dashboardRedirect({ isAuthenticated: true, currentUser: { mustChangePassword: true }, hasShop: true, currentShop: shoes }, 'Shoes')).toBe('/change-password');
    expect(dashboardRedirect({ isAuthenticated: true, currentUser: {}, hasShop: false }, 'Shoes')).toBe('/register-shop');
    expect(dashboardRedirect({ isAuthenticated: true, currentUser: {}, hasShop: true, currentShop: shoes }, 'Clothes')).toBe('/dashboard');
    expect(dashboardRedirect({ isAuthenticated: true, currentUser: {}, hasShop: true, currentShop: { type: 'Clothes' } }, 'Shoes')).toBe('/dashboard/clothes');
    expect(dashboardRedirect({ isAuthenticated: true, currentUser: {}, hasShop: true, currentShop: shoes }, 'Shoes')).toBeNull();
  });
});

describe('colour variants', () => {
  const p = { stockQuantity: 12, imageUrl: 'main.jpg', variants: [{ color: 'Yellow', imageUrl: 'y.jpg', stockQuantity: 5 }, { color: 'Blue', imageUrl: '', stockQuantity: 4 }, { color: 'Red', imageUrl: 'r.jpg', stockQuantity: 3 }] };
  it('reads stock and picture per colour', () => {
    expect(hasVariants(p)).toBe(true);
    expect(stockOfColor(p, 'yellow')).toBe(5);
    expect(stockOfColor(p, 'Red')).toBe(3);
    expect(imageOfColor(p, 'Yellow')).toBe('y.jpg');
    expect(imageOfColor(p, 'Blue')).toBe('main.jpg');
    expect(swatchOf('Blue')).toBe('#2563eb');
  });
  it('rejects bad colour rows', () => {
    expect(validateVariants([{ color: '', stockQuantity: 1 }])).toMatch(/needs a name/);
    expect(validateVariants([{ color: 'Red', stockQuantity: 1 }, { color: 'red', stockQuantity: 2 }])).toMatch(/twice/);
    expect(validateVariants([{ color: 'Red', stockQuantity: -1 }])).toMatch(/0 or more/);
    expect(validateVariants(p.variants)).toBe('');
    expect(cleanVariants([{ color: ' Red ', stockQuantity: '3' }])).toEqual([{ color: 'Red', imageUrl: '', stockQuantity: 3 }]);
  });
});
