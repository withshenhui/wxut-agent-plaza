import userRequest from './userRequest';

// 「我的智能体」：用户自建轻量知识库问答智能体（全部需登录且具备 agent.create 权限）
export function listMyAgents() {
  return userRequest.get('/my-agents');
}

export function createMyAgent(data) {
  return userRequest.post('/my-agents', data);
}

export function updateMyAgent(id, data) {
  return userRequest.put(`/my-agents/${id}`, data);
}

export function deleteMyAgent(id) {
  return userRequest.delete(`/my-agents/${id}`);
}

export function submitMyAgent(id, data) {
  return userRequest.post(`/my-agents/${id}/submit`, data);
}

export function withdrawMyAgent(id) {
  return userRequest.post(`/my-agents/${id}/withdraw`);
}

export function listMyKbOptions() {
  return userRequest.get('/my-agents/kb-options');
}

export function listCategories() {
  return userRequest.get('/categories');
}
