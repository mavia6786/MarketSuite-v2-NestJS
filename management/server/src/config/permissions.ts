// Single source of truth for roles and permissions (RBAC).
// Every sensitive route is guarded with @RequirePermissions('<permission>') — see common/guards/permissions.guard.ts.
// Permissions are plain strings 'area.action'. A role is just a named set of permissions.
export const PERMISSIONS = [
  'products.view', 'products.create', 'products.edit', 'products.delete', 'stock.adjust',
  'sales.view', 'sales.create', 'sales.refund',
  'reports.view', 'finance.view',
  'expenses.view', 'expenses.manage',
  'suppliers.view', 'suppliers.manage', 'purchases.receive', 'supplier.pay',
  'staff.view', 'staff.manage', 'attendance.mark', 'payroll.view', 'payroll.manage',
  'users.manage', 'shop.edit', 'audit.view',
] as const;

export type Permission = (typeof PERMISSIONS)[number];
export const ROLES = ['Owner', 'Manager', 'Cashier', 'StockManager', 'Accountant'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  // Everything, including user management and shop profile.
  Owner: PERMISSIONS,
  // Runs the shop day to day: no user management, no shop profile, no payroll payments.
  Manager: [
    'products.view', 'products.create', 'products.edit', 'products.delete', 'stock.adjust',
    'sales.view', 'sales.create', 'sales.refund',
    'reports.view', 'finance.view',
    'expenses.view', 'expenses.manage',
    'suppliers.view', 'suppliers.manage', 'purchases.receive', 'supplier.pay',
    'staff.view', 'staff.manage', 'attendance.mark', 'payroll.view',
    'audit.view',
  ],
  // Point of sale only.
  Cashier: ['products.view', 'sales.view', 'sales.create'],
  // Catalogue and stock.
  StockManager: [
    'products.view', 'products.create', 'products.edit', 'stock.adjust',
    'suppliers.view', 'suppliers.manage', 'purchases.receive',
  ],
  // Money side.
  Accountant: [
    'products.view', 'sales.view', 'reports.view', 'finance.view',
    'expenses.view', 'expenses.manage',
    'suppliers.view', 'supplier.pay',
    'staff.view', 'payroll.view', 'payroll.manage',
    'audit.view',
  ],
};

/** Roles an Owner may assign through the user-management API. 'Owner' is never assignable through the API. */
export const ASSIGNABLE_ROLES: string[] = ROLES.filter((r) => r !== 'Owner');

export const normalizeRole = (role: unknown): Role => (ROLES.includes(role as Role) ? (role as Role) : 'Cashier');
export const permissionsFor = (role: unknown): string[] => [...ROLE_PERMISSIONS[normalizeRole(role)]];
export const hasPermission = (role: unknown, permission: string): boolean => permissionsFor(role).includes(permission);
