import axios from 'axios';

import adminRequest, { apiBase } from './request';
import { friendlyHttpError } from './httpError';

const request = axios.create({
  baseURL: apiBase,
  timeout: 10000,
});

// 公开接口也会带上当前登录用户 token：用于按身份过滤（如待分配用户只看制度建设）与「我的」私有智能体详情
request.interceptors.request.use((config) => {
  const token = localStorage.getItem('user_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// 响应拦截：解包 { code, message, data }
request.interceptors.response.use(
  (res) => {
    const { code, message, data } = res.data;
    if (code === 200) return data;
    return Promise.reject(new Error(message || '请求失败'));
  },
  (err) => Promise.reject(new Error(friendlyHttpError(err))),
);

// 搜索智能体（支持分类和关键词）
export function searchAgents({ categoryId, keyword, page = 1, size = 100, includeBuilding, includeDisabled, status, recommend } = {}) {
  return request.get('/agents', { params: { categoryId, keyword, page, size, includeBuilding, includeDisabled, status, recommend } });
}

// 管理端搜索（带管理员 token，可看用户自建未公开智能体并做审核筛选）
export function adminSearchAgents({ categoryId, keyword, page = 1, size = 100, includeBuilding, includeDisabled, status, recommend, adminView, publishStatus } = {}) {
  return adminRequest.get('/agents', { params: { categoryId, keyword, page, size, includeBuilding, includeDisabled, status, recommend, adminView, publishStatus } });
}

// 广场公开统计（总数/已上线/建设中/累计访问；不受当前用户开放范围过滤影响）
export function publicStats() {
  return request.get('/agents/public-stats');
}

// 获取推荐智能体
export function getRecommendedAgents() {
  return request.get('/agents/recommended');
}

// 获取智能体详情
export function getAgentDetail(id) {
  return request.get(`/agents/${id}`);
}

// 获取所有分类
export function getCategories() {
  return request.get('/categories');
}

// 管理端：创建智能体
export function createAgent(data) {
  const adminReq = import('./request').then(m => m.default);
  return adminReq.then(r => r.post('/agents', data));
}

// 管理端：更新智能体
export function updateAgent(id, data) {
  const adminReq = import('./request').then(m => m.default);
  return adminReq.then(r => r.put(`/agents/${id}`, data));
}

// 管理端：删除智能体
export function deleteAgent(id) {
  const adminReq = import('./request').then(m => m.default);
  return adminReq.then(r => r.delete(`/agents/${id}`));
}

// 管理端：审核用户自建智能体（{ approve, note, categoryId }）
export function reviewAgent(id, data) {
  return adminRequest.put(`/agents/${id}/review`, data);
}

// 管理端：可绑定知识库选项（scope=official 仅返回公开且已审核通过的库）
export function getKbOptionsAdmin() {
  return adminRequest.get('/my-agents/kb-options', { params: { scope: 'official' } });
}
