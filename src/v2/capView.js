/* 能力广场视图层：由 docs/原型_能力广场_2026-12-25/app.js 的列表/详情渲染逻辑迁移而来，
   数据与令牌改为服务端下发（/api/v1/cap/**），供 V2Capability.jsx 挂载。 */
const MCP_BASE = 'https://aicenter.wxut.edu.cn/mcp/';
export let TOKEN_RAW = '';
export let TOKEN_MASKED = '';
export let TOKEN_EXPIRES = '';
export let TOKEN_STATUS = 'active';
export let BOUND_USER = '';
export let TOKEN_LAST_USED = '';
export let DATA_SCOPE = '';
export let SCOPE_LABEL = '';
export let COLLEGE_NAME = '';
export let USER_ROLE = '';
export function setTokenCtx(ctx) {
  ctx = ctx || {};
  TOKEN_RAW = ctx.token || '';
  TOKEN_MASKED = ctx.tokenMasked || '';
  TOKEN_EXPIRES = ctx.expiresAt || '';
  TOKEN_STATUS = ctx.status || 'active';
  BOUND_USER = ctx.boundUser || '';
  TOKEN_LAST_USED = ctx.lastUsedAt || '';
  DATA_SCOPE = ctx.dataScope || '';
  SCOPE_LABEL = ctx.scopeLabel || '';
  COLLEGE_NAME = ctx.collegeName || '';
  USER_ROLE = ctx.role || '';
  copyStore['my-token'] = TOKEN_RAW;
}
function mcpConfigJson(id, url) {
  const tk = TOKEN_RAW || '<你的接入令牌>';
  return '{\n  "mcpServers": {\n    "' + id + '": {\n      "url": "' + url + '",\n      "headers": {\n        "Authorization": "Bearer ' + tk + '"\n      }\n    }\n  }\n}';
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
/* ---------------- 图标（24 线框，继承 currentColor） ---------------- */
const ICONS = {
  news: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 8h6M7 12h10M7 16h10"/><path d="M15 8h2"/>',
  cart: '<path d="M4 5h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h7.8a1.5 1.5 0 0 0 1.5-1.2L20 8H7"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5z"/><path d="M8 7h8M8 11h6"/>',
  activity: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="m9 15 2 2 4-4"/>',
  flask: '<path d="M9 3h6M10 3v6l-5.2 8.8A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-3.2L14 9V3"/><path d="M7.5 16h9"/>',
  cap: '<path d="m2.5 9 9.5-5 9.5 5-9.5 5z"/><path d="M6.5 11.5V16c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-4.5"/><path d="M21.5 9v5"/>',
  building: '<path d="M4 21V5.5L12 3l8 2.5V21"/><path d="M2.5 21h19"/><path d="M8 8h2M14 8h2M8 12h2M14 12h2M8 16h2M14 16h2"/><path d="M10 21v-3h4v3"/>',
  policy: '<rect x="5" y="4" width="14" height="17" rx="2.2"/><path d="M9 4V2.8h6V4"/><path d="M8.5 9h7M8.5 13h7M8.5 17h4.5"/>',
  data: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8 14h3M8 17.5h6"/>',
  guide: '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2.2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-2.9 8.2-7 10-4.1-1.8-7-5.5-7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  check: '<path d="m5 12.5 4.2 4.2L19 7"/>'
};
function icon(name, size) {
  const s = size || 18;
  return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.spark) + '</svg>';
}

const CLIENTS = {
  workbuddy: { label: 'WorkBuddy', short: 'WorkBuddy' },
  dsh: { label: 'DSH', short: 'DSH' },
  qoder: { label: 'Qoder', short: 'Qoder' },
  lingma: { label: '通义灵码', short: '通义灵码' },
  trae: { label: 'TRAE', short: 'TRAE' },
  codebuddy: { label: 'CodeBuddy', short: 'CodeBuddy' },
  comate: { label: '文心快码', short: '文心快码' },
  cherry: { label: 'Cherry Studio', short: 'Cherry Studio' }
};
const CLIENT_ORDER = ['workbuddy', 'dsh', 'qoder', 'lingma', 'trae', 'codebuddy', 'comate', 'cherry'];
/* 公开 MCP 为通用远程 Streamable HTTP，以下国内常用 MCP 客户端均可接入 */
const PUBLIC_MCP_CLIENTS = ['workbuddy', 'dsh', 'qoder', 'lingma', 'trae', 'codebuddy', 'comate', 'cherry'];
const LEVELS = {
  public: { label: '完全公开', cls: 'ok' },
  campus: { label: '校内授权', cls: 'campus' }
};
const CATEGORIES = ['校园资讯', '招标采购', '图书文化', '第二课堂', '科研产出', '教务课程', '校园设施', '制度政策', '校园数据'];
const CLIENT_HINT = {
  mcp: {
    workbuddy: {
      hint: '在 WorkBuddy 的 MCP 设置中添加远程服务器（Streamable HTTP），保存后新建会话即可调用。以下为通用 JSON 配置示例，字段以客户端当前版本为准。',
      steps: ['打开 WorkBuddy 的 MCP / 连接器设置，选择「添加远程 MCP」', '粘贴右侧 JSON（或只填服务地址），保存并启用', '回到对话，直接提问即可触发工具调用（如“最近学校有什么新闻？”）']
    },
    dsh: {
      hint: 'XixiBuddy（DSH）已接入统一插件市场：点击顶栏「插件」进入插件面板，在「发现」标签搜索并安装对应插件，一键启用；也可按下方 JSON 手动添加远程 MCP。',
      steps: ['打开 XixiBuddy（Web 端或桌面端），使用统一身份认证登录', '点击顶栏「插件」进入插件面板，在「发现」标签搜索并安装本能力对应的插件', '在「已安装」确认启用后新建会话，用自然语言提问即可调用（或按右侧 JSON 手动添加远程 MCP）']
    },
    qoder: {
      hint: '在 Qoder 的 MCP 设置中添加远程 MCP（Streamable HTTP），或把下方配置合并到项目的 mcp.json 中。',
      steps: ['打开 Qoder 的 MCP 设置，选择添加远程服务器', '粘贴右侧 JSON 配置并保存', '在对话中直接提问，或在 Agent 中授权调用该工具']
    },
    lingma: {
      hint: '在通义灵码的 MCP 服务设置中添加远程服务器（Streamable HTTP），粘贴下方 JSON 配置并保存；入口与字段以当前版本为准。',
      steps: ['打开通义灵码设置，进入 MCP 服务配置', '新增自定义 MCP 服务器，粘贴右侧 JSON 配置', '保存并启用后，在对话中直接提问触发工具调用']
    },
    trae: {
      hint: '在 TRAE 的「设置 → MCP」中添加自定义远程 MCP 服务器（Streamable HTTP），粘贴下方 JSON 配置并启用；入口以当前版本为准。',
      steps: ['打开 TRAE 设置，找到 MCP 服务器配置', '添加自定义 MCP 服务器，粘贴右侧 JSON 配置并保存', '在对话或 Builder 中提问，按提示授权工具调用']
    },
    codebuddy: {
      hint: '在 CodeBuddy 的 MCP 设置中新增自定义远程服务器（Streamable HTTP），粘贴下方 JSON 配置并启用；部分版本也可合并到 mcp.json。',
      steps: ['打开 CodeBuddy 的 MCP 设置', '添加自定义 MCP 服务器，粘贴右侧 JSON 配置', '启用后在对话中提问，按提示授权调用']
    },
    comate: {
      hint: '在文心快码的 MCP 配置中新增远程服务器，粘贴下方 JSON 配置并保存；入口与字段以当前版本为准。',
      steps: ['打开文心快码设置，进入 MCP 配置', '新增自定义 MCP 服务器，粘贴右侧 JSON 配置', '保存启用后，在对话中提问触发工具调用']
    },
    cherry: {
      hint: '在 Cherry Studio 的「设置 → MCP 服务器」中添加远程服务器（Streamable HTTP），粘贴右侧 JSON 中的服务地址；保存后在会话中启用该工具。',
      steps: ['打开 Cherry Studio「设置 → MCP 服务器」，点击添加', '类型选择远程 / Streamable HTTP，粘贴右侧 JSON 中的服务地址', '在对话中启用该 MCP 工具后直接提问']
    }
  },
  skill: {
    workbuddy: {
      hint: '在 WorkBuddy 的技能 / 扩展中导入该 Skill（SKILL.md），并确保已接入依赖的 MCP 能力。',
      steps: ['先在 WorkBuddy 中接入依赖的 MCP（见下方「依赖能力」）', '在技能设置中导入或粘贴右侧 SKILL.md', '在对话中提出技能适用的问题（如“最近学校有什么新闻？”）']
    },
    dsh: {
      hint: 'XixiBuddy（DSH）在顶栏「插件」→ 插件面板中安装并启用对应插件后即可使用技能；也可手动导入 SKILL.md。',
      steps: ['确认依赖的 MCP 能力已启用（在顶栏「插件」→「发现」中安装对应插件）', '使用统一身份认证登录 XixiBuddy，新建会话即可使用内置技能，或手动导入 SKILL.md', '按技能适用的问题提问即可']
    },
    qoder: {
      hint: '在 Qoder 中安装或导入该 Skill，并先在 MCP 设置中接入依赖的 MCP 能力。',
      steps: ['在 Qoder 的 MCP 设置中添加依赖的 MCP 服务', '将 SKILL.md 放入 Qoder 技能目录或通过技能入口导入', '在对话中提出技能适用的问题，由 Agent 按步骤调用 MCP']
    }
  }
};

export { icon, esc, mcpConfigJson, CLIENTS, CLIENT_ORDER, LEVELS, PUBLIC_MCP_CLIENTS };
let CAPS = [];
export function setCaps(list) { CAPS = Array.isArray(list) ? list : []; }
export function getCaps() { return CAPS; }
const byId = (id) => CAPS.find((c) => c.id === id);
export { byId, getDep };
const getDep = (c) => (c.dep ? byId(c.dep) : null);
const xixiPluginOf = (c) => (c && c.xixiPlugin) || null;
const pluginForCap = (c) => CAPS.find((x) => x.kind === 'plugin' && x.xixiPlugin && x.xixiPlugin.capId === c.id) || null;
export const copyStore = {};

function toolCountLabel(c) {
  if (c.kind !== 'mcp') return '';
  if (c.toolCountLabel) return c.toolCountLabel;
  return (c.tools ? c.tools.length : 0) + ' 个工具';
}

function skillMd(c) {
  const s = c.skill || {};
  const lines = ['---', 'name: ' + c.id, 'description: ' + (s.desc || c.tagline), '---', '', '# ' + c.name, ''];
  if (s.what) lines.push(s.what, '');
  if (s.steps && s.steps.length) {
    lines.push('## 使用步骤');
    s.steps.forEach((x, i) => lines.push((i + 1) + '. ' + x));
    lines.push('');
  }
  if (c.dep) {
    lines.push('## 依赖 MCP');
    const d = byId(c.dep);
    lines.push('- ' + (d ? d.name + '（' + toolCountLabel(d) + '）' : c.dep));
  }
  return lines.join('\n');
}

function renderableSources(c) {
  if (c.dataSources && c.dataSources.length) return c.dataSources;
  const dep = getDep(c);
  return dep && dep.dataSources ? dep.dataSources : [];
}
function renderableList(c, key) {
  if (c[key] && c[key].length) return c[key];
  const dep = getDep(c);
  return dep && dep[key] ? dep[key] : [];
}

/* ============================================================
   列表页
   ============================================================ */
const PAGE_SIZE = 12;
export const state = {
  tab: 'all',
  q: '',
  sel: { category: {}, level: {}, client: {}, status: {} },
  page: 1,
  detailClient: null
};

function matchSearch(c, q) {
  if (!q) return true;
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const dep = getDep(c);
  const hay = [
    c.name, c.tagline, c.desc, c.category, c.provider, c.id, c.id,
    dep ? dep.name : '', dep ? dep.id : '',
    (c.tools || []).map((t) => t.name + ' ' + t.desc).join(' '),
    (c.dataSources || []).map((d) => d.table + ' ' + d.label + ' ' + d.fields + ' ' + d.rule).join(' '),
    (c.skill && c.skill.what) || ''
  ].join(' ').toLowerCase();
  return hay.includes(s);
}

function selectedKeys(group) {
  return Object.keys(state.sel[group]).filter((k) => state.sel[group][k]);
}

function baseList() {
  return CAPS.filter((c) => (state.tab === 'all' || c.kind === state.tab) && matchSearch(c, state.q));
}

function applyFilters(list) {
  const cats = selectedKeys('category');
  const levels = selectedKeys('level');
  const clis = selectedKeys('client');
  const sts = selectedKeys('status');
  return list.filter((c) => {
    if (cats.length && !cats.includes(c.category)) return false;
    if (levels.length && !levels.includes(c.level)) return false;
    if (clis.length && !clis.some((k) => c.clients.includes(k))) return false;
    if (sts.length && !sts.includes(c.status)) return false;
    return true;
  });
}

function countFor(base, field, value) {
  const others = { category: [], level: [], client: [], status: [] };
  Object.keys(others).forEach((g) => {
    if (g === field) return;
    others[g] = selectedKeys(g);
  });
  return base.filter((c) => {
    if (field === 'client') { if (!c.clients.includes(value)) return false; }
    else if (c[field] !== value) return false;
    if (others.category.length && !others.category.includes(c.category)) return false;
    if (others.level.length && !others.level.includes(c.level)) return false;
    if (others.client.length && !others.client.some((k) => c.clients.includes(k))) return false;
    if (others.status.length && !others.status.includes(c.status)) return false;
    return true;
  }).length;
}

function filterGroupHtml(base, field, title, options) {
  const sel = state.sel[field];
  return '<div class="fgrp"><div class="ft">' + title + '</div>' + options.map(([val, label]) => (
    '<label class="fopt' + (sel[val] ? ' on' : '') + '" data-filter="' + field + '" data-value="' + esc(val) + '">' +
      '<i class="cbx"></i><span class="lb">' + esc(label) + '</span><em>' + countFor(base, field, val) + '</em>' +
    '</label>'
  )).join('') + '</div>';
}

function cardHtml(c) {
  const dep = getDep(c);
  const building = c.status === 'building';
  const isPlugin = c.kind === 'plugin';
  const kindTag = isPlugin ? '<span class="cap-kind plugin">插件</span>'
    : (c.kind === 'mcp' ? '<span class="cap-kind mcp">MCP</span>' : '<span class="cap-kind skill">Skill</span>');
  const metaLeft = isPlugin
    ? 'XixiBuddy 插件' + (c.version && c.version !== '—' ? ' · ' + c.version : '')
    : (c.kind === 'mcp'
      ? toolCountLabel(c) + (c.version && c.version !== '—' ? ' · ' + c.version : '')
      : (building ? '筹备中' : '依赖 ' + (dep ? dep.name : '—') + ' · ' + c.version));
  const upd = (!building && !isPlugin && c.updated && c.updated !== '—') ? '最新数据 ' + c.updated : '';
  const levelTag = '<span class="v2-tag ' + (LEVELS[c.level] ? LEVELS[c.level].cls : 'slate') + '">' + (LEVELS[c.level] ? LEVELS[c.level].label : c.level) + '</span>';
  const clShort = c.clients.map((k) => (CLIENTS[k] ? (CLIENTS[k] ? CLIENTS[k].short : k) : k));
  const clientsTxt = clShort.length > 3 ? clShort.slice(0, 3).join(' · ') + ' +' + (clShort.length - 3) : clShort.join(' · ');
  const clientsFull = clShort.join(' · ');
  return '<a class="v2-mdl-card cap-card' + (building ? ' building' : '') + '" href="#/cap/' + c.id + '">' +
    '<div class="cap-card-top">' +
      '<span class="cap-icon ' + c.tint + '">' + icon(c.icon) + '</span>' +
      '<span class="cap-name">' + esc(c.name) + '</span>' + kindTag +
    '</div>' +
    '<div class="cap-desc">' + esc(c.tagline) + '</div>' +
    '<div class="cap-meta"><span class="l">' + esc(metaLeft) + '</span><span>' + esc(upd) + '</span></div>' +
    '<div class="cap-tags"><span class="v2-tag slate">' + esc(c.category) + '</span>' + levelTag + (building ? '<span class="v2-tag off">建设中</span>' : '') + '</div>' +
    '<div class="cap-foot">' +
      (building ? '<span class="v2-dot-off"><i></i>建设中</span>' : '<span class="v2-dot-on"><i></i>已上架</span>') +
      '<span class="cl" title="支持客户端：' + esc(clientsFull) + '">' + esc(clientsTxt) + '<span class="go">›</span></span>' +
    '</div>' +
  '</a>';
}

function pagerHtml(page, total) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (total <= PAGE_SIZE) return '';
  let btns = '';
  for (let i = 1; i <= Math.min(pages, 8); i++) {
    btns += '<button class="' + (i === page ? 'on' : '') + '" data-page="' + i + '">' + i + '</button>';
  }
  return '<div class="v2-mdl-pager">' +
    '<span class="tot">共 ' + total + ' 项能力 · 第 ' + page + '/' + pages + ' 页</span>' +
    '<div class="v2-pager">' +
      '<button data-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>‹</button>' +
      btns +
      '<button data-page="' + (page + 1) + '"' + (page >= pages ? ' disabled' : '') + '>›</button>' +
    '</div></div>';
}

export function renderListPage() {
  const base = baseList();
  const filtered = applyFilters(base);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (state.page > pages) state.page = pages;
  if (state.page < 1) state.page = 1;
  const list = filtered.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
  const filterActive = !!state.q.trim() || ['category', 'level', 'client', 'status'].some((g) => selectedKeys(g).length);
  const tabCounts = {
    all: CAPS.length,
    mcp: CAPS.filter((c) => c.kind === 'mcp').length,
    skill: CAPS.filter((c) => c.kind === 'skill').length,
    plugin: CAPS.filter((c) => c.kind === 'plugin').length
  };
  const levelOpts = [['public', LEVELS.public.label], ['campus', LEVELS.campus.label]];
  const clientOpts = CLIENT_ORDER.map((k) => [k, (CLIENTS[k] ? (CLIENTS[k] ? CLIENTS[k].label : k) : k)]);
  const statusOpts = [['live', '已上架'], ['building', '建设中']];
  const catAll = CATEGORIES.slice();
  CAPS.forEach((x) => { if (x.category && !catAll.includes(x.category)) catAll.push(x.category); });
  const catOpts = catAll.filter((c) => base.some((x) => x.category === c)).map((c) => [c, c]);

  return '' +
  '<div class="cap-head">' +
    '<div>' +
      '<h2>插件广场</h2>' +
      '<p>面向全校师生与智能体的 MCP 工具、Skills 技能与 XixiBuddy 插件统一目录 · 官方审核上架 · 登录后自动配置个人接入令牌，在 WorkBuddy、DSH、Qoder 等 ' + PUBLIC_MCP_CLIENTS.length + ' 款国内常用客户端中直接调用</p>' +
    '</div>' +
    '<div class="cap-head-actions">' +
      '<button class="v2-btn ghost" data-open-modal="myaccess">' + icon('lock') + '我的接入</button>' +
      '<a class="v2-btn ghost" href="#/cap/guide">' + icon('info') + '操作指南</a>' +
      '<button class="v2-btn ghost" data-open-modal="apply">' + icon('spark') + '申请上架</button>' +
    '</div>' +
  '</div>' +
  '<div class="v2-body">' +
    '<div class="v2-ai-banner cap-banner">' +
      '<div class="xab-avatar"><img src="./v2-xixi.png" alt="锡锡"></div>' +
      '<div class="xab-body">' +
        '<span class="xab-label">插件广场 · 官方能力</span>' +
        '<div class="xab-text">发现学校官方发布的 <b>MCP 工具</b>、<b>Skills 技能</b>与 <b>XixiBuddy 插件</b>。公开能力免申请，登录后已自动配置<b>个人接入令牌</b>，点开任一能力复制配置即可在 <b>WorkBuddy</b>、<b>DSH</b>、<b>Qoder</b> 等 ' + PUBLIC_MCP_CLIENTS.length + ' 款国内常用客户端中调用；XixiBuddy 插件可在客户端顶栏「插件」→ 插件面板中一键安装；校内能力按账号权限与数据范围授权。</div>' +
      '</div>' +
    '</div>' +
    '<div class="cap-toolbar">' +
      '<div class="v2-tabs">' +
        '<div class="v2-tab' + (state.tab === 'all' ? ' on' : '') + '" data-tab="all">全部<span class="n">' + tabCounts.all + '</span></div>' +
        '<div class="v2-tab' + (state.tab === 'mcp' ? ' on' : '') + '" data-tab="mcp">MCP 服务器<span class="n">' + tabCounts.mcp + '</span></div>' +
        '<div class="v2-tab' + (state.tab === 'skill' ? ' on' : '') + '" data-tab="skill">Skills 技能<span class="n">' + tabCounts.skill + '</span></div>' +
        '<div class="v2-tab' + (state.tab === 'plugin' ? ' on' : '') + '" data-tab="plugin">XixiBuddy 插件<span class="n">' + tabCounts.plugin + '</span></div>' +
      '</div>' +
      '<div class="v2-m-search">' + icon('search') +
        '<input id="capSearch" type="text" value="' + esc(state.q) + '" placeholder="搜索能力名称、工具、数据源…" autocomplete="off">' +
        '<span class="cnt">' + (filterActive ? filtered.length + ' / ' + CAPS.length + ' 项' : '共 ' + CAPS.length + ' 项') + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="v2-mdl-layout">' +
      '<aside class="v2-mdl-filter">' +
        '<div class="fh"><span>筛选</span>' + (filterActive ? '<span class="rst" data-reset="1">重置</span>' : '') + '</div>' +
        filterGroupHtml(base, 'category', '数据分类', catOpts) +
        filterGroupHtml(base, 'level', '数据级别', levelOpts) +
        filterGroupHtml(base, 'client', '支持客户端', clientOpts) +
        filterGroupHtml(base, 'status', '状态', statusOpts) +
      '</aside>' +
      '<div class="v2-mdl-main">' +
        '<div class="v2-model-grid">' +
          (list.length ? list.map(cardHtml).join('') : '<div class="v2-empty">没有找到匹配的能力，换个关键词或筛选条件试试</div>') +
        '</div>' +
        pagerHtml(state.page, filtered.length) +
      '</div>' +
    '</div>' +
    '<div class="cap-steps-banner">' +
      '<div class="cap-step-card"><span class="cap-step-no">1</span><div><div class="t">在广场找到能力</div><div class="d">按分类、客户端或关键词筛选；详情页可查看工具清单、数据来源、不开放字段与更新日期。</div></div></div>' +
      '<div class="cap-step-card"><span class="cap-step-no">2</span><div><div class="t">复制配置或一键安装插件</div><div class="d">公开 MCP 详情页「接入方式」直接复制已带个人接入令牌的 Streamable HTTP 配置；Skill 导入 SKILL.md；XixiBuddy 插件在客户端顶栏「插件」→ 插件面板搜索安装，安装后自动注册对应能力。</div></div></div>' +
      '<div class="cap-step-card"><span class="cap-step-no">3</span><div><div class="t">在对话中直接调用</div><div class="d">在 WorkBuddy、DSH、Qoder 等客户端中用自然语言提问即可触发只读工具；XixiBuddy Web 端由网关按登录用户注入个人令牌，所有调用按令牌限流与审计。</div></div></div>' +
    '</div>' +
  '</div>';
}

/* ============================================================
   详情页
   ============================================================ */
function toolHtml(t) {
  const tags = t.planned
    ? '<span class="v2-tag off">规划中</span>'
    : '<span class="v2-tag ok">只读</span>' + (t.restricted ? '<span class="v2-tag campus">校内授权</span>' : '');
  return '<div class="cap-tool">' +
    '<div class="cap-tool-head"><span class="cap-tool-name">' + esc(t.name) + '</span>' + tags + '</div>' +
    '<div class="cap-tool-desc">' + esc(t.desc) + '</div>' +
    ((t.params && t.params.length) ? '<div class="cap-params">' + t.params.map((p) => '<span class="cap-param">' + esc(p) + '</span>').join('') + '</div>' : '') +
    (t.returns ? '<div class="cap-tool-ret"><b>返回：</b>' + esc(t.returns) + '</div>' : '') +
  '</div>';
}

function depCardHtml(dep) {
  return '<a class="cap-dep" href="#/cap/' + dep.id + '">' +
    '<span class="cap-icon ' + dep.tint + '">' + icon(dep.icon) + '</span>' +
    '<div class="cap-dep-tx"><div class="t">' + esc(dep.name) + '</div><div class="d">依赖能力 · ' + esc(dep.kind === 'mcp' ? toolCountLabel(dep) : dep.category) + '</div></div>' +
    icon('right', 14) +
  '</a>';
}

function sidePublicHtml(c) {
  const isMcp = c.kind === 'mcp';
  const clients = c.clients;
  const active = (state.detailClient && clients.includes(state.detailClient)) ? state.detailClient : (clients[0] || 'workbuddy');
  const tabs = '<div class="cap-ctabs' + (clients.length > 3 ? ' wrap' : '') + '">' + clients.map((k) => (
    '<div class="cap-ctab' + (k === active ? ' on' : '') + '" data-client="' + k + '">' + esc((CLIENTS[k] ? (CLIENTS[k] ? CLIENTS[k].short : k) : k)) + '</div>'
  )).join('') + '</div>';
  const cfgSet = isMcp ? CLIENT_HINT.mcp : CLIENT_HINT.skill;
  let hint = cfgSet[active] ? cfgSet[active].hint : '';
  let steps = cfgSet[active] ? cfgSet[active].steps : [];
  const clientLabel = CLIENTS[active] ? (CLIENTS[active] ? CLIENTS[active].label : active) : active;
  const pubPlugin = pluginForCap(c);
  if (active === 'dsh' && pubPlugin) {
    hint = '统一插件市场已上架「' + pubPlugin.name + '」XixiBuddy 插件：登录后点击顶栏「插件」进入插件面板，在「发现」标签搜索安装即可一键启用，Web 端由网关注入当前用户个人令牌；也可按下方 JSON 手动添加远程 MCP。';
    steps = ['打开 XixiBuddy（Web 端 /v2/buddy/ 或桌面端），使用统一身份认证登录', '点击顶栏「插件」进入插件面板，在「发现」标签搜索「' + pubPlugin.name + '」并安装/启用', '新建会话直接提问即可调用；也可以按右侧 JSON 手动添加远程 MCP'];
  }

  if (isMcp) {
    const url = c.endpoint;
    const cfg = mcpConfigJson(c.id, url);
    const tokenTip = '<div class="cap-token-tip">' + icon('lock') + '<div>已为当前登录账号（' + esc(BOUND_USER || '当前账号') + '）<b>自动配置个人接入令牌</b>，下方配置可直接复制使用；令牌与统一身份绑定、服务端只存哈希与密文，可在「我的接入」查看或重置。</div></div>';
    copyStore['url-' + c.id] = url;
    copyStore['cfg-' + c.id] = cfg;
    return '<aside class="cap-dside"><div class="cap-side">' +
      '<div class="cap-side-title">接入方式<small>远程 MCP · 只读</small></div>' +
      tabs +
      tokenTip +
      '<div class="cap-hint">' + esc(hint) + '</div>' +
      '<pre class="cap-code">' + esc(cfg) + '</pre>' +
      '<div class="cap-btn-row"><button class="v2-btn" data-copy-key="cfg-' + c.id + '" data-copy-msg="已复制接入配置">' + icon('copy') + '复制配置</button></div>' +
      '<div style="margin-top:10px">' +
        '<div class="cap-kv"><span class="k">服务地址</span><span class="v copyable"><code>' + esc(url) + '</code><span class="copy-mini" data-copy-key="url-' + c.id + '" data-copy-msg="已复制服务地址">复制</span></span></div>' +
        '<div class="cap-kv"><span class="k">传输协议</span><span class="v">Streamable HTTP</span></div>' +
        '<div class="cap-kv"><span class="k">认证方式</span><span class="v">个人接入令牌 · 已自动配置（Authorization: Bearer）</span></div>' +
        '<div class="cap-kv"><span class="k">调用限制</span><span class="v">只读 · 按令牌限流 60 次/分</span></div>' +
        '<div class="cap-kv"><span class="k">支持客户端</span><span class="v">' + esc(clients.map((k) => (CLIENTS[k] ? (CLIENTS[k] ? CLIENTS[k].label : k) : k)).join(' / ')) + '</span></div>' +
      '</div>' +
      '<div class="cap-steps"><div class="cap-steps-t">在 ' + esc(clientLabel) + ' 中接入</div><ol>' + steps.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol></div>' +
    '</div></aside>';
  }

  const dep = getDep(c);
  const md = skillMd(c);
  const skillTokenTip = '<div class="cap-token-tip">' + icon('lock') + '<div>技能依赖的公开 MCP 调用需携带<b>个人接入令牌</b>：已为当前登录账号自动配置，按依赖 MCP 详情页「接入方式」复制的配置即可直接使用。</div></div>';
  copyStore['md-' + c.id] = md;
  copyStore['cfg-' + c.id] = md;
  return '<aside class="cap-dside"><div class="cap-side">' +
    '<div class="cap-side-title">接入方式<small>SKILL.md 技能包</small></div>' +
    tabs +
    skillTokenTip +
    '<div class="cap-hint">' + esc(hint) + '</div>' +
    '<pre class="cap-code">' + esc(md) + '</pre>' +
    '<div class="cap-btn-row"><button class="v2-btn" data-copy-key="md-' + c.id + '" data-copy-msg="已复制 SKILL.md 摘要">' + icon('copy') + '复制 SKILL.md</button></div>' +
    '<div style="margin-top:10px">' +
      '<div class="cap-kv"><span class="k">类型</span><span class="v">SKILL.md 技能包</span></div>' +
      '<div class="cap-kv"><span class="k">文件</span><span class="v">' + esc((c.skill && c.skill.files ? c.skill.files.length : 1) + ' 个（' + ((c.skill && c.skill.files) || ['SKILL.md']).join('、') + '）') + '</span></div>' +
      '<div class="cap-kv"><span class="k">依赖能力</span><span class="v">' + esc(dep ? dep.name : '—') + '</span></div>' +
      '<div class="cap-kv"><span class="k">认证方式</span><span class="v">个人接入令牌 · 已自动配置（依赖 MCP 校验）</span></div>' +
      '<div class="cap-kv"><span class="k">调用限制</span><span class="v">只读 · 按令牌限流 60 次/分</span></div>' +
    '</div>' +
    (dep ? depCardHtml(dep) : '') +
    '<div class="cap-steps"><div class="cap-steps-t">在 ' + esc(clientLabel) + ' 中启用</div><ol>' + steps.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol></div>' +
  '</div></aside>';
}

function sidePluginHtml(c) {
  const xp = xixiPluginOf(c) || {};
  const install = c.install || {};
  const accessNote = c.accessNote || (c.level === 'campus'
    ? '校内授权插件：在 XixiBuddy 客户端顶栏「插件」→ 插件面板中安装并启用，使用统一身份认证登录后按账号权限与数据范围访问。'
    : 'XixiBuddy 插件：在客户端顶栏「插件」→ 插件面板中安装并启用，安装后自动注册对应能力。');
  const steps = [
    '打开 XixiBuddy（Web 端 /v2/buddy/ 或桌面端），使用统一身份认证登录',
    '点击顶栏「插件」进入插件面板，在「发现」标签搜索「' + c.name + '」或插件包名 ' + (xp.packageName || '') + ' 并安装/启用',
    xp.capId
      ? '安装后即可在会话中调用对应 MCP 工具；Web 端由网关按登录用户自动注入个人接入令牌，无需手动粘贴'
      : '安装后自动注册对应校园 MCP 服务或技能，按账号权限与数据范围访问'
  ];
  if (xp.packageName) copyStore['pkg-' + c.id] = xp.packageName;
  return '<aside class="cap-dside"><div class="cap-side">' +
    '<div class="cap-side-title">安装方式<small>XixiBuddy 插件市场</small></div>' +
    '<div class="cap-lock">' + icon('shield') + '<div>' + esc(accessNote) + '</div></div>' +
    '<div style="margin-top:10px">' +
      '<div class="cap-kv"><span class="k">插件包名</span><span class="v copyable"><code>' + esc(xp.packageName || '—') + '</code>' + (xp.packageName ? '<span class="copy-mini" data-copy-key="pkg-' + c.id + '" data-copy-msg="已复制插件包名">复制</span>' : '') + '</span></div>' +
      '<div class="cap-kv"><span class="k">市场入口</span><span class="v">' + esc((install.market || '顶栏「插件」→ 插件面板「发现」')) + '</span></div>' +
      '<div class="cap-kv"><span class="k">版本</span><span class="v">' + esc(xp.version || c.version || '—') + '</span></div>' +
      '<div class="cap-kv"><span class="k">可用客户端</span><span class="v">' + esc(c.clients.map((k) => (CLIENTS[k] ? (CLIENTS[k] ? CLIENTS[k].label : k) : k)).join(' / ')) + '</span></div>' +
      (xp.capId ? '<div class="cap-kv"><span class="k">关联 MCP</span><span class="v"><a class="v2-link" href="#/cap/' + esc(xp.capId) + '">查看 ' + esc(xp.capId) + ' 详情</a></span></div>' : '') +
    '</div>' +
    '<div class="cap-steps"><div class="cap-steps-t">在 XixiBuddy 中安装</div><ol>' + steps.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol></div>' +
  '</div></aside>';
}

function sideCampusHtml(c) {
  const dep = getDep(c);
  const isMcp = c.kind === 'mcp';
  const steps = Array.isArray(c.accessSteps) && c.accessSteps.length ? c.accessSteps : (isMcp
    ? (c.id === 'xixi-policy'
      ? ['安装并打开 DSH，使用统一身份认证登录', '点击顶栏「插件」进入插件面板，启用「校园制度」插件（已内置）', '新建会话后提问制度 / 办事流程 / 校情问题']
      : ['安装并打开 DSH，使用统一身份认证登录', '点击顶栏「插件」进入插件面板，启用「校园数据」插件（已内置）', '新建会话后按权限范围提问；服务端按账号角色与数据范围（全校 / 本学院）返回结果'])
    : ['安装并打开 DSH，使用统一身份认证登录', '点击顶栏「插件」进入插件面板，启用对应校园插件与技能', '新建会话，直接按技能适用的问题提问']);
  const accessNote = c.accessNote || (isMcp
    ? '校内授权能力，不提供公网免登录地址，仅通过 DSH 内置插件访问。'
    : '已随 DSH 内置，无需手动安装；依赖对应校园能力插件。');
  return '<aside class="cap-dside"><div class="cap-side">' +
    '<div class="cap-side-title">接入方式<small>校内授权</small></div>' +
    '<div class="cap-lock">' + icon('lock') + '<div>' + esc(accessNote) + '</div></div>' +
    '<div style="margin-top:10px">' +
      '<div class="cap-kv"><span class="k">调用方式</span><span class="v">' + esc(isMcp ? (c.connectVia || '校内 MCP · 客户端内置') : 'DSH 内置技能') + '</span></div>' +
      '<div class="cap-kv"><span class="k">认证方式</span><span class="v">统一身份认证 + RBAC 数据范围（DSH 插件会话）</span></div>' +
      '<div class="cap-kv"><span class="k">' + (isMcp ? '工具数量' : '文件') + '</span><span class="v">' + esc(isMcp ? toolCountLabel(c) : ((c.skill && c.skill.files) || ['SKILL.md']).join('、')) + '</span></div>' +
      '<div class="cap-kv"><span class="k">可用客户端</span><span class="v">' + esc(c.clients.map((k) => (CLIENTS[k] ? (CLIENTS[k] ? CLIENTS[k].label : k) : k)).join(' / ')) + '</span></div>' +
    '</div>' +
    (dep ? depCardHtml(dep) : '') +
    '<div class="cap-steps"><div class="cap-steps-t">' + esc(c.stepsTitle || '在 DSH 中启用') + '</div><ol>' + steps.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol></div>' +
  '</div></aside>';
}

function sideBuildingHtml(c) {
  const dep = getDep(c);
  return '<aside class="cap-dside"><div class="cap-side">' +
    '<div class="cap-side-title">接入方式<small>建设中</small></div>' +
    '<div class="cap-lock">' + icon('lock') + '<div>该能力正在建设中，暂未开放接入。数据源确认并完成口径审核后，将在此处更新服务地址与配置。</div></div>' +
    (dep ? depCardHtml(dep) : '') +
    '<div class="cap-steps"><div class="cap-steps-t">当前状态</div><ol><li>数据源 / 口径确认中</li><li>工具与权限评审</li><li>上架后在此页提供接入配置</li></ol></div>' +
  '</div></aside>';
}

export function renderDetailPage(c) {
  const isPlugin = c.kind === 'plugin';
  const isMcp = c.kind === 'mcp';
  const dep = getDep(c);
  const building = c.status === 'building';
  const sources = renderableSources(c);
  const exclusions = renderableList(c, 'exclusions');
  const notes = renderableList(c, 'notes');
  const xp = xixiPluginOf(c) || {};
  const levelTag = '<span class="v2-tag ' + (LEVELS[c.level] ? LEVELS[c.level].cls : 'slate') + '">' + (LEVELS[c.level] ? LEVELS[c.level].label : c.level) + '</span>';
  const statusTag = building ? '<span class="v2-tag off">建设中</span>' : '<span class="v2-tag ok">已上架</span>';
  const kindTag = isPlugin ? '<span class="cap-kind plugin">XixiBuddy 插件</span>'
    : ('<span class="cap-kind ' + c.kind + '">' + (isMcp ? 'MCP 服务器' : 'Skill 技能') + '</span>');
  const updatedTxt = c.updated && c.updated !== '—' ? c.updated : '待数据源到位';
  const methodTxt = isPlugin
    ? 'XixiBuddy 插件 · 顶栏「插件」→ 插件面板'
    : (isMcp
      ? (building ? '规划中' : (c.level === 'public' ? '远程 MCP · Streamable HTTP' : (c.connectVia || '校内 MCP · 客户端内置')))
      : (building ? '规划中' : (c.level === 'public' ? 'SKILL.md 技能包' : 'DSH 内置技能')));

  let actions = '';
  if (isPlugin) {
    if (xp.packageName) copyStore['pkg-' + c.id] = xp.packageName;
    actions = (xp.packageName ? '<button class="v2-btn ghost" data-copy-key="pkg-' + c.id + '" data-copy-msg="已复制插件包名">' + icon('copy') + '复制插件包名</button>' : '') +
      (xp.capId ? '<a class="v2-btn" href="#/cap/' + esc(xp.capId) + '">' + icon('right') + '查看关联 MCP</a>' : '');
  } else if (building) {
    actions = '<button class="v2-btn ghost" disabled>' + icon('lock') + '建设中，暂未开放接入</button>';
  } else if (isMcp && c.level === 'public') {
    actions = '<button class="v2-btn ghost" data-copy-key="url-' + c.id + '" data-copy-msg="已复制服务地址">' + icon('copy') + '复制服务地址</button>' +
      '<button class="v2-btn" data-copy-key="cfg-' + c.id + '" data-copy-msg="已复制接入配置">' + icon('copy') + '复制接入配置</button>';
  } else if (!isMcp && c.level === 'public') {
    const md = skillMd(c);
    copyStore['md-' + c.id] = md;
    actions = '<button class="v2-btn" data-copy-key="md-' + c.id + '" data-copy-msg="已复制 SKILL.md 摘要">' + icon('copy') + '复制 SKILL.md</button>';
  }

  /* 事实卡 */
  const facts = isPlugin ? [
    { k: '数据级别', v: LEVELS[c.level] ? LEVELS[c.level].label : c.level },
    { k: '安装方式', v: methodTxt },
    { k: '支持客户端', v: c.clients.map((k) => (CLIENTS[k] ? (CLIENTS[k] ? CLIENTS[k].label : k) : k)).join(' / ') },
    { k: '插件包名', v: xp.packageName || '—' }
  ] : [
    { k: '数据级别', v: (LEVELS[c.level] ? LEVELS[c.level].label : c.level) + (c.level === 'public' ? ' · 个人令牌已配置' : ' · 按账号数据范围') },
    { k: isMcp ? '调用方式' : '安装方式', v: methodTxt },
    { k: '支持客户端', v: c.clients.map((k) => (CLIENTS[k] ? (CLIENTS[k] ? CLIENTS[k].label : k) : k)).join(' / ') },
    { k: isMcp ? '数据更新' : '依赖能力', v: isMcp ? updatedTxt : (dep ? dep.name : (building ? '待评估' : '—')) }
  ];
  const factsHtml = '<div class="cap-facts">' + facts.map((f) => (
    '<div class="cap-fact"><div class="k">' + esc(f.k) + '</div><div class="v">' + esc(f.v) + '</div></div>'
  )).join('') + '</div>';

  /* 第一块内容：工具 / 技能 / 插件 */
  let capabilityPanel = '';
  if (isPlugin) {
    capabilityPanel = '<section class="cap-panel">' +
      '<h3>' + icon('spark') + '插件说明 <span class="cnt">XixiBuddy 插件包 · ' + esc(xp.version || c.version || '—') + '</span></h3>' +
      '<div class="cap-panel-sub">' + esc(c.desc) + '</div>' +
      '<div class="cap-code-head">安装与启用</div>' +
      '<ol class="cap-steps-list">' +
        '<li>打开 XixiBuddy（Web 端 /v2/buddy/ 或桌面端），使用统一身份认证登录</li>' +
        '<li>点击顶栏「插件」进入插件面板，在「发现」标签搜索「' + esc(c.name) + '」或包名 <code>' + esc(xp.packageName || '—') + '</code> 并安装/启用</li>' +
        '<li>' + esc(xp.capId ? '安装后即可在会话中调用对应 MCP 工具；Web 端由网关按登录用户自动注入个人接入令牌' : '安装后自动注册对应校园能力，按账号权限与数据范围访问') + '</li>' +
      '</ol>' +
      '<div class="cap-tbl-wrap"><table class="v2-tbl"><thead><tr><th style="width:26%">插件信息</th><th>值</th></tr></thead><tbody>' +
        '<tr><td><code>package</code></td><td>' + esc(xp.packageName || '—') + '</td></tr>' +
        '<tr><td><code>source</code></td><td>' + esc(xp.path || '—') + (xp.commit ? ' @ ' + esc(String(xp.commit).slice(0, 8)) : '') + '</td></tr>' +
        (xp.capId ? '<tr><td><code>capId</code></td><td><a class="v2-link" href="#/cap/' + esc(xp.capId) + '">' + esc(xp.capId) + '</a>（统一插件目录关联）</td></tr>' : '') +
      '</tbody></table></div>' +
    '</section>';
  } else if (isMcp) {
    const lock = c.level === 'campus'
      ? '<div class="cap-lock">' + icon('lock') + '<div>' + esc(c.toolsLock || '校内授权能力：以下工具清单为概括展示，完整参数 schema、返回字段与数据样例仅对已授权账号开放；调用时按账号角色与数据范围（全校 / 本学院）鉴权。') + '</div></div>'
      : '';
    capabilityPanel = '<section class="cap-panel">' +
      '<h3>' + icon('spark') + '提供的能力 <span class="cnt">' + esc(toolCountLabel(c)) + (building ? ' · 规划中' : ' · 全部只读') + '</span></h3>' +
      lock +
      (c.tools || []).map(toolHtml).join('') +
    '</section>';
  } else {
    const s = c.skill || {};
    const files = s.files || [];
    capabilityPanel = '<section class="cap-panel">' +
      '<h3>' + icon('spark') + (building ? '技能内容（规划）' : '技能内容') + ' <span class="cnt">' + (building ? '待建设' : 'SKILL.md · ' + files.length + ' 个文件') + '</span></h3>' +
      '<div class="cap-panel-sub">' + esc(s.what || c.desc) + '</div>' +
      ((s.steps && s.steps.length) ? '<div class="cap-code-head">使用步骤</div><ol class="cap-steps-list">' + s.steps.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol>' : '') +
      (!building ? (
        '<div class="cap-code-head"><span>SKILL.md 预览</span><span class="cap-copy" data-copy-key="md-' + c.id + '" data-copy-msg="已复制 SKILL.md 摘要">复制</span></div>' +
        '<pre class="cap-code">' + esc(skillMd(c)) + '</pre>' +
        (files.length ? '<div class="cap-file-chips">' + files.map((f) => '<span class="cap-file-chip">' + esc(f) + '</span>').join('') + '</div>' : '')
      ) : '') +
    '</section>';
  }

  /* 数据来源与口径 */
  const dsRows = sources.map((d) => (
    '<tr>' +
      '<td><code>' + esc(d.table) + '</code><br>' + esc(d.label) + '</td>' +
      '<td>' + esc(d.rows) + '</td>' +
      '<td>' + esc(d.rule) + (d.fields && d.fields !== '—' ? '<br><span style="color:var(--p-t4)">字段：' + esc(d.fields) + '</span>' : '') + '</td>' +
    '</tr>'
  )).join('');
  const sourceCnt = isMcp ? (building ? '规划中' : '只读查询') : (dep ? '继承自 ' + dep.name : '规划中');
  const sourcePanel = '<section class="cap-panel">' +
    '<h3>' + icon('shield') + '数据来源与口径 <span class="cnt">' + esc(sourceCnt) + '</span></h3>' +
    (sources.length
      ? '<div class="cap-tbl-wrap"><table class="v2-tbl"><thead><tr><th style="width:24%">数据表 / 来源</th><th style="width:22%">有效数据</th><th>口径与字段</th></tr></thead><tbody>' + dsRows + '</tbody></table></div>'
      : '<div class="cap-panel-sub">数据源尚未确定。</div>') +
    (exclusions.length
      ? '<div class="cap-excl"><div class="cap-excl-t">' + icon('lock') + '不开放 / 不返回的内容</div><ul>' + exclusions.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>'
      : '') +
  '</section>';

  /* 调用示例 */
  let examplePanel = '';
  if (c.example && !building) {
    if (isMcp) {
      copyStore['ex-' + c.id] = c.example.call;
      examplePanel = '<section class="cap-panel">' +
        '<h3>' + icon('info') + '调用示例</h3>' +
        '<div class="cap-ask">你可以这样问：<b>“' + esc(c.example.ask) + '”</b></div>' +
        '<div class="cap-code-head"><span>工具调用（示意）</span><span class="cap-copy" data-copy-key="ex-' + c.id + '" data-copy-msg="已复制工具调用">复制</span></div>' +
        '<pre class="cap-code">' + esc(c.example.call) + '</pre>' +
        '<div class="cap-code-head"><span>返回示例' + (c.example.resultNote ? '（' + esc(c.example.resultNote) + '）' : '') + '</span></div>' +
        '<pre class="cap-code">' + esc(c.example.result) + '</pre>' +
      '</section>';
    } else {
      examplePanel = '<section class="cap-panel">' +
        '<h3>' + icon('info') + '使用示例</h3>' +
        '<div class="cap-ask">你可以这样问：<b>“' + esc(c.example.ask) + '”</b></div>' +
        (c.example.note ? '<div class="cap-panel-sub" style="margin-top:8px">' + esc(c.example.note) + '</div>' : '') +
      '</section>';
    }
  }

  const notesPanel = notes.length
    ? '<section class="cap-panel"><h3>' + icon('shield') + '数据边界与合规</h3><ul class="cap-notes">' + notes.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></section>'
    : '';

  const notice = building
    ? '<div class="cap-notice">' + icon('info') + '<div>该能力正在建设中，暂未开放接入。' + esc(c.tagline) + '</div></div>'
    : (isPlugin
      ? '<div class="cap-notice">' + icon('spark') + '<div>XixiBuddy 插件：与客户端顶栏「插件」→ 插件面板同步的统一目录条目，安装后自动注册对应能力；Web 端按登录用户注入个人接入令牌并留痕审计。</div></div>'
      : (c.level === 'campus'
        ? '<div class="cap-notice">' + icon('lock') + '<div>' + esc(c.notice || '校内授权能力：需通过 DSH 统一身份认证并按账号数据范围调用；不在公网提供免登录地址，也不在广场展示个人数据样例。') + '</div></div>'
        : ''));

  const mainContent = isPlugin
    ? capabilityPanel + notesPanel
    : capabilityPanel + sourcePanel + examplePanel + notesPanel;

  return '<div class="cap-dwrap">' +
    '<a class="cap-back" href="#/cap">' + icon('back') + '返回插件广场</a>' +
    '<div class="cap-dhero' + (building ? ' building' : '') + '">' +
      '<span class="cap-icon ' + c.tint + '">' + icon(c.icon) + '</span>' +
      '<div class="cap-dtitle">' +
        '<div class="cap-dname-row"><h2>' + esc(c.name) + '</h2>' + kindTag + levelTag + statusTag + '</div>' +
        '<div class="cap-ddesc">' + esc(c.desc) + '</div>' +
        '<div class="cap-dmeta">' +
          '<span>提供方：<b>' + esc(c.provider) + '</b></span>' +
          '<span>版本：<b>' + esc(c.version) + '</b></span>' +
          '<span>' + (isPlugin ? '安装方式' : (isMcp ? '工具数量' : '依赖能力')) + '：<b>' + esc(isPlugin ? 'XixiBuddy 插件市场' : (isMcp ? toolCountLabel(c) : (dep ? dep.name : (building ? '待评估' : '—')))) + '</b></span>' +
          (c.updated && c.updated !== '—' ? '<span>最新数据：<b>' + esc(c.updated) + '</b></span>' : '') +
        '</div>' +
      '</div>' +
      (actions ? '<div class="cap-dactions">' + actions + '</div>' : '') +
    '</div>' +
    notice +
  '</div>' +
  '<div class="v2-body cap-dbody">' +
    factsHtml +
    '<div class="cap-dgrid">' +
      '<div class="cap-dmain">' + mainContent + '</div>' +
      (isPlugin ? sidePluginHtml(c) : (building ? sideBuildingHtml(c) : (c.level === 'campus' ? sideCampusHtml(c) : sidePublicHtml(c)))) +
    '</div>' +
  '</div>';
}

/* ============================================================
   顶栏 / 页脚 / 弹窗
   ============================================================ */
/* ============================================================
   弹窗（我的接入 / 申请上架）；接入指南已独立为 #/cap/guide 页面
   ============================================================ */
function scopeText() {
  if (SCOPE_LABEL) return SCOPE_LABEL;
  if (DATA_SCOPE === 'all') return '全校数据范围';
  if (DATA_SCOPE === 'college') return '本学院数据范围' + (COLLEGE_NAME ? '（' + COLLEGE_NAME + '）' : '');
  if (DATA_SCOPE === 'none') return '仅公开能力（无学籍数据范围）';
  return '正在读取账号数据范围…';
}
function scopePermText() {
  if (DATA_SCOPE === 'all') return '公开能力 + 全校 / 学院 / 制度数据（全校范围）';
  if (DATA_SCOPE === 'college') return '公开能力 + 本学院数据 + 制度政策（学院范围，越权自动拦截）';
  if (DATA_SCOPE === 'none') return '公开能力 + 制度政策（无学籍数据范围）';
  return '按账号角色与学院自动判定';
}
export function modalHtml(type) {
  if (type === 'myaccess') {
    const exp = TOKEN_EXPIRES ? String(TOKEN_EXPIRES).replace('T', ' ').slice(0, 10) : '—';
    const lastUsed = TOKEN_LAST_USED ? String(TOKEN_LAST_USED).replace('T', ' ').slice(0, 16) : '暂未使用';
    const statusTxt = TOKEN_STATUS === 'revoked' ? '已吊销（再次打开任一 MCP 会自动重新开通）' : '生效中 · 有效期至 ' + esc(exp) + '（180 天）';
    return '' +
      '<p>公开 MCP 与校内数据 / 制度 MCP 共用<b>个人接入令牌</b>鉴权，令牌已与当前统一身份账号绑定；公开 MCP 的配置已自动写入详情页「接入方式」，直接复制即可使用。</p>' +
      '<div class="cap-kv"><span class="k">绑定账号</span><span class="v">' + esc(BOUND_USER || '当前账号') + '（统一身份认证）</span></div>' +
      '<div class="cap-kv"><span class="k">令牌</span><span class="v copyable"><code>' + esc(TOKEN_MASKED || '—') + '</code>' + (TOKEN_RAW ? '<span class="copy-mini" data-copy-key="my-token" data-copy-msg="已复制个人接入令牌">复制</span>' : '') + '</span></div>' +
      '<div class="cap-kv"><span class="k">状态</span><span class="v">' + statusTxt + '</span></div>' +
      '<div class="cap-kv"><span class="k">数据范围</span><span class="v">' + esc(scopeText()) + '</span></div>' +
      '<div class="cap-kv"><span class="k">权限范围</span><span class="v">' + esc(scopePermText()) + '</span></div>' +
      '<div class="cap-kv"><span class="k">最近使用</span><span class="v">' + esc(lastUsed) + '</span></div>' +
      '<div class="cap-kv"><span class="k">调用限制</span><span class="v">按令牌限流 60 次/分 · 全部调用留痕审计</span></div>' +
      '<div class="cap-btn-row" style="margin-top:14px">' +
        '<button class="v2-btn ghost" data-copy-key="my-token" data-copy-msg="已复制个人接入令牌">' + icon('copy') + '复制令牌</button>' +
        '<button class="v2-btn ghost" data-cap-action="reset-token">' + icon('lock') + '重置令牌</button>' +
      '</div>' +
      '<p style="margin-top:10px;color:var(--p-t3);font-size:12px">令牌在服务端只保存哈希与密文，重置后旧令牌立即失效；如发现泄露请及时重置。</p>';
  }
  if (type === 'apply') {
    return '' +
      '<p><b>一期（当前）</b>：插件广场仅发布信息化与数据服务中心审核的官方 MCP 与 Skills，暂不开放第三方或院系自助上架。</p>' +
      '<p><b>后续开放</b>：院系 / 部门可提交能力说明、工具清单、数据来源与字段口径、敏感数据影响评估、维护联系人与更新承诺，由信息化与数据服务中心审核后上架。</p>' +
      '<h4>上架前需要准备</h4>' +
      '<ul class="cap-notes">' +
        '<li>能力名称、分类、简介与适用场景</li>' +
        '<li>MCP 工具清单（名称、参数、返回字段、只读 / 写入属性）或 Skill 的 SKILL.md 与依赖</li>' +
        '<li>数据来源表、过滤口径（CDC 墓碑、测试数据清洗等）与不开放字段清单</li>' +
        '<li>数据级别：完全公开 / 校内授权；校内授权需说明 RBAC 数据范围</li>' +
        '<li>维护人、更新频率与下线机制</li>' +
      '</ul>' +
      '<p style="margin-top:10px">联系信息化与数据服务中心：<a class="v2-link" href="mailto:dcc@wxut.edu.cn">dcc@wxut.edu.cn</a></p>';
  }
  return '';
}
export function modalTitle(type) {
  return type === 'myaccess' ? '我的接入' : type === 'apply' ? '申请上架能力' : '';
}
const MODAL_TITLES = { myaccess: '我的接入', apply: '申请上架能力' };
export function modalTitleOf(type) { return MODAL_TITLES[type] || ''; }
