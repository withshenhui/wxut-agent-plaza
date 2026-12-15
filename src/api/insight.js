import adminRequest, { apiBase } from './request';

/** 数据洞察使用统计（后台仪表盘） */
export function usage() {
  return adminRequest.get('/insight/usage');
}

/** 数据洞察工作台访问上报（fire-and-forget，无需登录态），供使用排名统计 */
export function trackView(workbench) {
  try {
    fetch(`${apiBase}/insight/track-view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workbench }),
    }).catch(() => {});
  } catch (e) { /* ignore */ }
}
