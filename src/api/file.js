import adminRequest from './request';

export function uploadFile(formData) {
  return adminRequest.post('/files/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
}

export function getFileInfo(id) {
  return adminRequest.get(`/files/${id}`);
}

export function deleteFile(id) {
  return adminRequest.delete(`/files/${id}`);
}

export async function downloadFile(id, filename) {
  const token = localStorage.getItem('admin_token') || '';
  const base = import.meta.env.PROD ? '/agent-plaza/api/v1' : '/api/v1';
  const res = await fetch(`${base}/files/download/${id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename || 'file';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
