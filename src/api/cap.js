import userRequest from './userRequest';

/** 能力广场（V2）：列表/详情/指引/申请 + 个人接入令牌（仅管理员，后端强制） */

export function listCapItems(params) {
  return userRequest.get('/cap/items', { params });
}

export function getCapItem(id) {
  return userRequest.get(`/cap/items/${encodeURIComponent(id)}`);
}

export function getCapGuide() {
  return userRequest.get('/cap/guide');
}

export function applyCap(body) {
  return userRequest.post('/cap/apply', body);
}

export function getCapTokenCurrent() {
  return userRequest.get('/cap/token/current');
}

export function resetCapToken() {
  return userRequest.post('/cap/token/reset');
}

export function revokeCapToken() {
  return userRequest.post('/cap/token/revoke');
}
