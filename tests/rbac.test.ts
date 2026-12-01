import { describe, expect, it } from 'vitest';
import { can, ROLES, PERMISSIONS } from '@/lib/rbac';

// These expectations mirror the permission matrix in the PRD (section 3).
describe('role permissions', () => {
  it('Super Admin can do everything', () => {
    for (const p of PERMISSIONS) expect(can('super_admin', p)).toBe(true);
  });

  it('Product Manager manages products but cannot see orders or the dashboard', () => {
    expect(can('product_manager', 'products.manage')).toBe(true);
    expect(can('product_manager', 'orders.view')).toBe(false);
    expect(can('product_manager', 'dashboard.view')).toBe(false);
    expect(can('product_manager', 'users.manage')).toBe(false);
  });

  it('Order Manager handles orders but cannot edit products or settings', () => {
    expect(can('order_manager', 'orders.manage')).toBe(true);
    expect(can('order_manager', 'orders.export')).toBe(true);
    expect(can('order_manager', 'products.manage')).toBe(false);
    expect(can('order_manager', 'settings.manage')).toBe(false);
  });

  it('Viewer is read-only', () => {
    expect(can('viewer', 'dashboard.view')).toBe(true);
    expect(can('viewer', 'orders.view')).toBe(true);
    expect(can('viewer', 'orders.manage')).toBe(false);
    expect(can('viewer', 'products.manage')).toBe(false);
    expect(can('viewer', 'orders.export')).toBe(false);
  });

  it('nobody but Super Admin manages users, settings or reads the audit log', () => {
    for (const r of ROLES.filter((r) => r !== 'super_admin')) {
      expect(can(r, 'users.manage')).toBe(false);
      expect(can(r, 'settings.manage')).toBe(false);
      expect(can(r, 'audit.view')).toBe(false);
    }
  });

  it('denies when there is no role', () => {
    expect(can(null, 'products.view')).toBe(false);
    expect(can(undefined, 'products.view')).toBe(false);
  });
});
