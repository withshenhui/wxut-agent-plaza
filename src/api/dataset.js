import userRequest from './userRequest';
import { apiBase } from './request';

const tok = () => localStorage.getItem('user_token') || localStorage.getItem('admin_token') || '';

export const listDatasets = () => userRequest.get('/dataset/list');
export const createDataset = (d) => userRequest.post('/dataset', d);
export const deleteDataset = (id) => userRequest.delete(`/dataset/${id}`);
export const getDataset = (id) => userRequest.get(`/dataset/${id}`);
export const listItems = (id, params) => userRequest.get(`/dataset/${id}/items`, { params });
export const runClean = (id, rules, thresholds) => userRequest.post(`/dataset/${id}/clean`, { rules, thresholds });
export const createAnnotTask = (id, d) => userRequest.post(`/dataset/${id}/annot-tasks`, d);
export const createVersion = (id, d) => userRequest.post(`/dataset/${id}/versions`, d);
export const pushTask = (id, tid) => userRequest.post(`/dataset/${id}/annot-tasks/${tid}/push`);
export const pullResult = (id, tid) => userRequest.post(`/dataset/${id}/annot-tasks/${tid}/pull`);

export function uploadFile(id, file) {
  const fd = new FormData();
  fd.append('file', file);
  return userRequest.post(`/dataset/${id}/upload`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
}
export function importAnnotResult(id, tid, file) {
  const fd = new FormData();
  fd.append('file', file);
  return userRequest.post(`/dataset/${id}/annot-tasks/${tid}/import-ls`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
}
export const exportLsUrl = (id, tid) => `${apiBase}/dataset/${id}/annot-tasks/${tid}/export-ls?token=${encodeURIComponent(tok())}`;
export const exportUrl = (id, format) => `${apiBase}/dataset/${id}/versions/export?format=${format}&token=${encodeURIComponent(tok())}`;
