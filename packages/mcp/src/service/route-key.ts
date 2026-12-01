const TENANT = '/admin/tenants/:tenant';

// An admin route as the catalogue keys it: the method and the path under a tenant.
export function route(method: string, suffix: string): string {
  return `${method} ${TENANT}${suffix}`;
}
