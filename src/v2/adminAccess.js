/** 是否可进入管理后台：平台管理员角色，或获授任一 admin.* / kb.manage 权限的用户。 */
export function hasAdminConsole(info) {
  if (!info) return false;
  if (info.role === 'admin') return true;
  const perms = info.perms || [];
  return perms.some((p) => typeof p === 'string' && (p.startsWith('admin.') || p === 'kb.manage'));
}
