export function getRoleHome(role) {
  const normalizedRole = String(role ?? '').toLowerCase().replace(/[\s_]+/g, '');
  if (normalizedRole.includes('admin')) return '/admin';
  if (normalizedRole.includes('outsider')) return '/outsider';
  return '/sales';
}
