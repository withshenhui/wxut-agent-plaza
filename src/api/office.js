import userRequest from './userRequest';

/** AI 办事大厅：办事指引生成与历史记录（登录本人） */

export function listOfficeScenarios() {
  return userRequest.get('/office/scenarios');
}

export function getOfficeHistory() {
  return userRequest.get('/office/history');
}

export function createOfficeGuide(body) {
  return userRequest.post('/office/guides', body, { timeout: 150000 });
}

export function getOfficeGuide(id) {
  return userRequest.get(`/office/guides/${id}`);
}

export function startOfficeGuide(id) {
  return userRequest.post(`/office/guides/${id}/start`);
}

export function doneOfficeGuide(id) {
  return userRequest.post(`/office/guides/${id}/done`);
}

/** 对办事指引回答反馈：{ feedback: 1|-1, reason, note } */
export function feedbackOfficeGuide(id, body) {
  return userRequest.post(`/office/guides/${id}/feedback`, body);
}
