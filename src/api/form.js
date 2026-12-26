import userRequest from './userRequest';
import { apiBase } from './request';

/** 智能填报 API（登录用户态）。SSE 用 EventSource 无法带 Authorization 头，token 走查询参数。 */

export function listTemplates(all) {
  return userRequest.get('/form/templates', { params: all ? { all: true } : {} });
}

export function uploadTemplate(file, name) {
  const fd = new FormData();
  fd.append('file', file);
  if (name) fd.append('name', name);
  return userRequest.post('/form/templates/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 180000,
  });
}

export function updateTemplate(id, body) {
  return userRequest.put(`/form/templates/${id}`, body);
}

export function deleteTemplate(id) {
  return userRequest.delete(`/form/templates/${id}`);
}

/** 撤销本人刚上传、尚未开始填报的自定义模板（上传预览取消/重新上传） */
export function deleteOwnTemplate(id) {
  return userRequest.delete(`/form/templates/mine/${id}`);
}

export function searchTeachers(keyword) {
  return userRequest.get('/form/teachers', { params: { keyword }, timeout: 30000 });
}

export function pageRecords(params) {
  return userRequest.get('/form/records', { params });
}

export function getRecord(id) {
  return userRequest.get(`/form/records/${id}`);
}

export function createRecord(body) {
  return userRequest.post('/form/records', body);
}

export function updateRecord(id, body) {
  return userRequest.put(`/form/records/${id}`, body, { timeout: 30000 });
}

export function aiMaterial(fieldKey, fieldLabel, current, templateId) {
  return userRequest.post('/form/ai-material', { fieldKey, fieldLabel, current, templateId }, { timeout: 60000 });
}

/** 自定义模板 AI 栏位：先写要点/初稿，再由 AI 润色成规范表述（也可留空起草） */
export function polishFieldText(fieldLabel, current, templateId, filled) {
  return userRequest.post('/form/ai-polish', { fieldLabel, current, templateId, filled }, { timeout: 90000 });
}

/** 本人数仓指标（教师大厅事项卡：教学评价 / 科研业绩，只读本人档案） */
export function myStats() {
  return userRequest.get('/form/my-stats', { timeout: 30000 });
}

/** 填报记忆（User Memory）：本人已填内容，供智能预填与 AI 起草参考 */
export function getFormMemory(templateId) {
  return userRequest.get('/form/memory', { params: templateId ? { templateId } : {} });
}

export function clearFormMemory() {
  return userRequest.delete('/form/memory');
}

export function deleteRecord(id) {
  return userRequest.delete(`/form/records/${id}`);
}

export function askAssistant(question) {
  return userRequest.post('/form/assistant', { question }, { timeout: 60000 });
}

/** SSE 填写流水线 URL（EventSource 直连） */
export function streamUrl(recordId) {
  const token = localStorage.getItem('user_token') || '';
  return `${apiBase}/form/records/${recordId}/stream?token=${encodeURIComponent(token)}`;
}

/** SSE 单字段重新起草 URL */
export function regenUrl(recordId, index) {
  const token = localStorage.getItem('user_token') || '';
  return `${apiBase}/form/records/${recordId}/regen?index=${index}&token=${encodeURIComponent(token)}`;
}
