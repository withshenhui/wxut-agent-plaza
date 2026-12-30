import React, { useState, useEffect, useCallback, useRef } from 'react';

// 与 V1 完全一致的后端接口地址（request.js 同源相对路径策略）
const API_BASE = import.meta.env.PROD ? '/agent-plaza/api/v1' : '/api/v1';
import { useNavigate } from 'react-router-dom';
import { Icon, Modal, Switch, Pager, Select, useToast, AgentAvatar, CAT_ICON, confirmDialog } from './ui.jsx';
import { useSiteConfig } from './V2App.jsx';
import * as agentApi from '../api/agent';
import * as catApi from '../api/category';
import * as modelApi from '../api/model';
import * as userApi from '../api/user';
import * as logApi from '../api/log';
import { summarizeLog } from './logContent.js';
import ClientAdmin from './V2ClientAdmin.jsx';
import * as fileApi from '../api/file';
import * as configApi from '../api/config';
import FeaturesAdmin, { RoleMatrix } from './V2FeaturesAdmin.jsx';
import { KbAdminPage, OaSyncPage, ContentSyncPage, HealthPage, LoginLogsPage, JobsPage, SensitivePage, UsagePage, GpuOverviewPage, GpuModelsPage, GpuUsagePage, GpuLogsPage, GlobalSearchPage, BatchOpsPage } from './AdminConsole.jsx';
import { FEATURE_DEFAULTS } from './featureConfig.js';
import ConversationAdmin from './ConversationAdmin.jsx';
import QualityAdmin from './QualityAdmin.jsx';
import * as feedbackApi from '../api/feedback';
import * as insightApi from '../api/insight';
import WecomSimulator from './WecomSimulator.jsx';

/* 管理后台菜单：1 级＝主题分组，2 级＝具体页；仪表盘为单页 1 级 */
const MENU_TREE = [
  { key: 'dashboard', icon: 'dashboard', label: '仪表盘' },
  { id: 'agent', icon: 'spark', label: '智能体', children: [
    { key: 'agents', icon: 'spark', label: '智能体管理' },
    { key: 'categories', icon: 'tag', label: '分类管理' },
    { key: 'recycle', icon: 'folder', label: '回收站' },
  ] },
  { id: 'model', icon: 'chip', label: '模型服务', children: [
    { key: 'models', icon: 'chip', label: '模型管理' },
    { key: 'llmprice', icon: 'chart', label: '价格雷达' },
    { key: 'llm', icon: 'sliders', label: '大模型配置' },
  ] },
  { id: 'compute', icon: 'chip', label: '算力服务器', children: [
    { key: 'gpu', icon: 'chip', label: '一体机' },
    { key: 'gpumodels', icon: 'sliders', label: '模型' },
    { key: 'gpusage', icon: 'chart', label: '用量' },
    { key: 'gpulogs', icon: 'doclog', label: '调用概览' },
  ] },
  { id: 'rbac', icon: 'users', label: '用户与权限', children: [
    { key: 'users', icon: 'users', label: '用户管理' },
    { key: 'roles', icon: 'clipboard', label: '角色权限' },
    { key: 'features', icon: 'ext', label: '前台功能管理' },
  ] },
  { id: 'content', icon: 'send', label: '内容运营', children: [
    { key: 'kbadmin', icon: 'book', label: '知识库管理' },
    { key: 'oasyncing', icon: 'doclog', label: '制度同步' },
    { key: 'contentsync', icon: 'download', label: '内容同步' },
    { key: 'xixi', icon: 'headset', label: '锡锡导员管理' },
    { key: 'quality', icon: 'chart', label: '运营与质量' },
    { key: 'feedback', icon: 'send', label: '意见反馈' },
    { key: 'clients', icon: 'download', label: '客户端管理' },
    { key: 'simulator', icon: 'phone', label: '企微仿真' },
    { key: 'sensitive', icon: 'warn', label: '敏感词' },
  ] },
  { id: 'settings', icon: 'gear', label: '系统设置', children: [
    { key: 'search', icon: 'search', label: '全局搜索' },
    { key: 'batch', icon: 'clipboard', label: '批量操作' },
    { key: 'basic', icon: 'gear', label: '基础配置' },
    { key: 'backup', icon: 'doclog', label: '配置备份' },
    { key: 'files', icon: 'folder', label: '文件管理' },
    { key: 'logs', icon: 'doclog', label: '操作日志' },
    { key: 'loginlogs', icon: 'users', label: '登录日志' },
    { key: 'health', icon: 'check', label: '服务健康' },
    { key: 'jobs', icon: 'download', label: '数据抓取' },
    { key: 'usage', icon: 'chart', label: '用量统计' },
    { key: 'conversations', icon: 'chat', label: '对话管理' },
  ] },
];
const TITLES = {
  dashboard: '仪表盘', agents: '智能体管理', categories: '分类管理', models: '模型管理', llmprice: '价格雷达',
  users: '用户管理', feedback: '意见反馈', xixi: '锡锡导员管理', llm: '大模型配置', basic: '基础配置',
  clients: '客户端管理', files: '文件管理', logs: '操作日志', features: '前台功能管理',
  simulator: '企微仿真', conversations: '对话管理', quality: '运营与质量', roles: '角色权限', recycle: '回收站', backup: '配置备份',
  kbadmin: '知识库管理', oasyncing: '制度同步', contentsync: '内容同步', sensitive: '敏感词与内容安全', health: '服务健康', jobs: '数据抓取', usage: '用量统计', loginlogs: '登录日志',
  gpu: '一体机', gpumodels: '一体机模型', gpusage: '一体机用量', gpulogs: '调用概览',
  search: '全局搜索', batch: '批量操作',
};

const ROUTE_KEYS = Object.keys(TITLES);
/* 后台子页 → 权限键（admin.*，role=admin 全通）：用于菜单按权限显隐 + 路由守卫。
   后端写接口已有 hasRole('ADMIN') 兜底；这里收敛"能进后台的非 admin 角色"的可见面。 */
const MENU_PERM = {
  dashboard: 'admin.dashboard',
  agents: 'admin.agent', categories: 'admin.agent', recycle: 'admin.agent',
  models: 'admin.model', llm: 'admin.config', llmprice: 'admin.model',
  gpu: 'admin.config', gpumodels: 'admin.config', gpusage: 'admin.config', gpulogs: 'admin.config',
  users: 'admin.user', roles: 'admin.user', features: 'admin.user',
  kbadmin: 'kb.manage', oasyncing: 'kb.manage', contentsync: 'kb.manage', xixi: 'admin.xixi', quality: 'admin.quality', feedback: 'admin.dashboard', clients: 'admin.file',
  simulator: 'admin.user', sensitive: 'admin.config',
  basic: 'admin.config', backup: 'admin.config', files: 'admin.file', logs: 'admin.log', loginlogs: 'admin.log',
  health: 'admin.config', jobs: 'admin.config', usage: 'admin.dashboard', conversations: 'admin.log',
  search: 'admin.dashboard', batch: 'admin.config',
};

/* 图标网格选择器：智能体用图标库，模型用供应商 logo */
const ICON_CHOICES = ['dashboard', 'spark', 'tag', 'chip', 'cap', 'grad', 'briefcase', 'book', 'flask', 'wrench', 'robot', 'clipboard', 'chart', 'users', 'heart', 'headset', 'sliders', 'gear', 'folder', 'doclog', 'search', 'code', 'construction', 'check', 'download', 'send', 'ext'];
const LOGO_CHOICES = [
  { key: 'deepseek', label: 'DeepSeek', src: './v2-deepseek.svg' },
  { key: 'qwen', label: '通义千问', src: './v2-qwen.svg' },
  { key: 'zhiyuan', label: '智谱 BAAI', src: './v2-zhiyuan.svg' },
  { key: 'xixi', label: '锡锡（无锡职大）', src: './v2-xixi.png' },
];
function IconPicker({ value, onChange, kind = 'icon' }) {
  if (kind === 'logo') {
    return (
      <div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
          {LOGO_CHOICES.map((l) => (
            <div key={l.key} onClick={() => onChange(l.src)} title={l.label}
              style={{ width: 86, height: 70, borderRadius: 10, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5,
                border: value === l.src ? '2px solid var(--el-primary)' : '1.5px solid var(--p-line2)', background: value === l.src ? 'var(--el-primary-l9)' : '#FAFBFD' }}>
              <img src={l.src} alt={l.label} style={{ width: 30, height: 30, objectFit: 'contain' }} />
              <div style={{ fontSize: 10.5, color: 'var(--p-t3)' }}>{l.label}</div>
            </div>
          ))}
        </div>
        <input className="v2-fm-i" value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="或粘贴自定义图标 URL（优先级高于左侧选择）" />
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(9, 1fr)', gap: 6 }}>
      {ICON_CHOICES.map((name) => (
        <div key={name} onClick={() => onChange(name)} title={name}
          style={{ height: 44, borderRadius: 9, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: value === name ? '2px solid var(--el-primary)' : '1.5px solid var(--p-line2)', background: value === name ? 'var(--el-primary-l9)' : '#FAFBFD', color: value === name ? 'var(--el-primary)' : 'var(--p-t2)' }}>
          <Icon name={name} size={19} />
        </div>
      ))}
    </div>
  );
}

/* 环形图（前台 DonutChart 同款） */
function AdminDonut({ data, unit = '', centerLabel = '' }) {
  const total = data.reduce((s, x) => s + x[1], 0) || 1;
  const R = 62, C = 2 * Math.PI * R;
  const colors = ['var(--el-primary)', 'var(--p-secondary)', 'var(--p-accent)', 'var(--p-success)', '#8B5CF6', '#94A3B8', '#38BDF8'];
  let acc = 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 14, flexWrap: 'wrap' }}>
      <svg viewBox="0 0 160 160" style={{ width: 148, height: 148, flexShrink: 0 }}>
        {data.map((x, i) => {
          const frac = x[1] / total;
          const dash = `${(frac * C).toFixed(1)} ${C}`;
          const off = (-acc * C).toFixed(1);
          acc += frac;
          return (
            <circle key={x[0]} cx="80" cy="80" r={R} fill="none" stroke={colors[i % colors.length]}
              stroke-width="21" stroke-dasharray={dash} stroke-dashoffset={off}
              transform="rotate(-90 80 80)" opacity="0.92">
              <title>{x[0]}：{x[1]}{unit}（{Math.round(frac * 100)}%）</title>
            </circle>
          );
        })}
        <text x="80" y="76" text-anchor="middle" font-size="20" font-weight="700" fill="var(--aink)">{total.toLocaleString()}</text>
        <text x="80" y="93" text-anchor="middle" font-size="9.5" fill="var(--p-t4)">{centerLabel}</text>
      </svg>
      <div style={{ flex: 1, minWidth: 130 }}>
        {data.map((x, i) => (
          <div key={x[0]} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', fontSize: 12 }}>
            <span style={{ width: 9, height: 9, borderRadius: 2.5, background: colors[i % colors.length], flexShrink: 0 }} />
            <span style={{ color: 'var(--p-t2)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x[0]}</span>
            <b style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--aink)' }}>{x[1]}{unit}</b>
            <span style={{ color: 'var(--p-t4)', width: 36, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{Math.round((x[1] / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* 表格骨架屏（前台 FundingSkeleton 同范式） */
function TableSkeleton({ rows = 6, kpis = false }) {
  return (
    <div className="v2-adm-sk">
      {kpis && <div className="sk-kpis"><div className="sk-kpi" /><div className="sk-kpi" /><div className="sk-kpi" /><div className="sk-kpi" /></div>}
      {kpis && <div className="sk-title" />}
      {Array.from({ length: rows }).map((_, i) => (
        <div className="sk-row" key={i}>
          <div className="sk-cir" />
          <div className="sk-ln" style={{ width: `${18 + (i % 3) * 6}%` }} />
          <div className="sk-chip" style={{ width: 64, marginLeft: 'auto' }} />
          <div className="sk-chip" style={{ width: 48 }} />
          <div className="sk-ln" style={{ width: 56 }} />
        </div>
      ))}
    </div>
  );
}

export default function V2Admin({ user, onLogout }) {
  const site = useSiteConfig();
  const [page, setPage] = useState(() => {
    // 初始 page 由地址栏决定：#/admin/{key}
    const h = window.location.hash || '';
    const seg = (h.split('#/admin/')[1] || '').split('?')[0].split('/')[0];
    return ROUTE_KEYS.includes(seg) ? seg : 'dashboard';
  });
  const navigate = useNavigate();
  const toast = useToast();
  // 分组菜单展开态：当前页所在分组默认展开
  const [openGroups, setOpenGroups] = useState(() => {
    const g = MENU_TREE.find((n) => n.children && n.children.some((c) => c.key === page));
    return g ? { [g.id]: true } : {};
  });
  useEffect(() => {
    const g = MENU_TREE.find((n) => n.children && n.children.some((c) => c.key === page));
    if (g) setOpenGroups((p) => (p[g.id] ? p : { ...p, [g.id]: true }));
  }, [page]);
  // 地址栏 → page（浏览器前进/后退/手输）
  useEffect(() => {
    const onHash = () => {
      const seg = (window.location.hash.split('#/admin/')[1] || '').split('?')[0].split('/')[0];
      setPage(ROUTE_KEYS.includes(seg) ? seg : 'dashboard');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  // 切换页面后回到顶部；禁用浏览器自动滚动恢复
  useEffect(() => { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; window.scrollTo(0, 0); }, [page]);
  // 点菜单 → page + 地址栏同步
  const go = useCallback((p) => {
    setPage(p);
    window.location.hash = '#/admin/' + p;
    window.scrollTo(0, 0);
  }, []);
  // 后台子页权限：role=admin 全通；其余按 admin.*（默认矩阵）显隐并守卫
  const isSysAdmin = user?.role === 'admin';
  const adminCan = (k) => isSysAdmin || !!(user && (user.perms || []).includes(k || 'admin.dashboard'));
  const menu = MENU_TREE
    .map((n) => (n.children ? { ...n, children: n.children.filter((c) => adminCan(MENU_PERM[c.key])) } : n))
    .filter((n) => (n.children ? n.children.length > 0 : adminCan(MENU_PERM[n.key])));
  const firstAllowedPage = () => {
    for (const n of MENU_TREE) {
      if (n.children) {
        for (const c of n.children) if (adminCan(MENU_PERM[c.key])) return c.key;
      } else if (adminCan(MENU_PERM[n.key])) return n.key;
    }
    return null;
  };
  useEffect(() => {
    if (!adminCan(MENU_PERM[page])) {
      const p = firstAllowedPage();
      if (p && p !== page) { setPage(p); window.location.hash = '#/admin/' + p; }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, user]);
  return (
    <div className="v2-admin-app">
      <aside className="v2-sidebar">
        <div className="v2-side-brand">
          <img src={site.logo} alt="无锡职业技术大学校徽" />
          <div><div className="t1">锡职大AI中台 <span style={{ fontSize: 9, color: 'var(--el-primary)', fontWeight: 700 }}>V2</span></div><div className="t2">WXUT AI CENTER · ADMIN</div></div>
        </div>
        <nav className="v2-side-menu">
          {menu.map((n) => (n.children ? (
            <React.Fragment key={n.id}>
              <div className={`v2-menu-item grp${openGroups[n.id] ? ' open' : ''}`} onClick={() => setOpenGroups((p) => ({ ...p, [n.id]: !p[n.id] }))}>
                <span className="ic"><Icon name={n.icon} /></span>{n.label}
                <span className="arr"><Icon name="chevD" size={12} style={{ transform: openGroups[n.id] ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} /></span>
              </div>
              {openGroups[n.id] && n.children.map((c) => (
                <div key={c.key} className={`v2-menu-item sub${page === c.key ? ' active' : ''}`} onClick={() => go(c.key)}>
                  <span className="ic"><Icon name={c.icon} /></span>{c.label}
                </div>
              ))}
            </React.Fragment>
          ) : (
            <div key={n.key} className={`v2-menu-item${page === n.key ? ' active' : ''}`} onClick={() => go(n.key)}>
              <span className="ic"><Icon name={n.icon} /></span>{n.label}
            </div>
          )))}
        </nav>
      </aside>
      <div className="v2-main">
        <header className="v2-admin-header">
          <div className="v2-hd-left"><span className="crumb">管理后台 /</span> {TITLES[page]}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div className="v2-user" onClick={() => navigate('/')}>
              <div className="ava">{(user?.nickname || user?.username || '管').slice(0, 1)}</div>
              <span className="nm">{user?.nickname || user?.username}</span>
            </div>
            <button className="v2-btn ghost" onClick={onLogout}>退出</button>
          </div>
        </header>
        <div className="v2-dash">
          {page === 'dashboard' && <Dashboard go={go} />}
          {page === 'agents' && <AgentsAdmin toast={toast} />}
          {page === 'categories' && <CatsAdmin toast={toast} />}
          {page === 'models' && <ModelsAdmin toast={toast} />}
          {page === 'llmprice' && <LlmPriceAdmin toast={toast} />}
          {page === 'users' && <UsersAdmin toast={toast} />}
          {page === 'feedback' && <FeedbackAdmin toast={toast} />}
          {page === 'xixi' && <XixiAdmin toast={toast} />}
          {page === 'llm' && <LlmAdmin toast={toast} />}
          {page === 'clients' && <ClientAdmin toast={toast} />}
          {page === 'basic' && <BasicAdmin toast={toast} />}
          {page === 'backup' && <BackupPage toast={toast} />}
          {page === 'roles' && <RolesPage toast={toast} />}
          {page === 'recycle' && <RecycleBin toast={toast} />}
          {page === 'kbadmin' && <KbAdminPage toast={toast} />}
          {page === 'oasyncing' && <OaSyncPage toast={toast} />}
          {page === 'contentsync' && <ContentSyncPage toast={toast} />}
          {page === 'health' && <HealthPage toast={toast} />}
          {page === 'loginlogs' && <LoginLogsPage toast={toast} />}
          {page === 'jobs' && <JobsPage toast={toast} />}
          {page === 'sensitive' && <SensitivePage toast={toast} />}
          {page === 'usage' && <UsagePage toast={toast} />}
          {page === 'gpu' && <GpuOverviewPage toast={toast} />}
          {page === 'gpumodels' && <GpuModelsPage toast={toast} />}
          {page === 'gpusage' && <GpuUsagePage toast={toast} />}
          {page === 'gpulogs' && <GpuLogsPage toast={toast} />}
          {page === 'features' && <FeaturesAdmin toast={toast} />}
          {page === 'simulator' && <WecomSimulator toast={toast} />}
          {page === 'files' && <FilesAdmin toast={toast} />}
          {page === 'logs' && <LogsAdmin />}
          {page === 'conversations' && <ConversationAdmin toast={toast} />}
          {page === 'quality' && <QualityAdmin toast={toast} />}
          {page === 'search' && <GlobalSearchPage toast={toast} go={go} />}
          {page === 'batch' && <BatchOpsPage toast={toast} go={go} />}
          <OpsAgent />
        </div>
      </div>
    </div>
  );
}

/* ================= 角色权限（独立页，复用「角色默认」矩阵） ================= */
function RolesPage({ toast }) {
  const [cfg, setCfg] = useState(null);
  useEffect(() => {
    configApi.getConfig('v2.features')
      .then((d) => {
        let v = null; try { v = JSON.parse(d?.configValue || 'null'); } catch { /* 走默认 */ }
        setCfg(v && Array.isArray(v.features) && v.features.length ? v : JSON.parse(JSON.stringify(FEATURE_DEFAULTS)));
      })
      .catch(() => setCfg(JSON.parse(JSON.stringify(FEATURE_DEFAULTS))));
  }, []);
  if (!cfg) return (
    <>
      <div className="v2-page-head"><div><div className="v2-ph-title">角色权限</div><div className="v2-ph-sub">四层角色 × 功能/权限点 的默认授权矩阵</div></div></div>
      <TableSkeleton rows={8} />
    </>
  );
  const save = async () => {
    try { await configApi.updateConfig('v2.features', JSON.stringify(cfg)); toast('角色默认权限已保存，前台刷新后生效'); }
    catch (e) { toast('保存失败：' + e.message); }
  };
  return (
    <>
      <div className="v2-page-head"><div><div className="v2-ph-title">角色权限</div><div className="v2-ph-sub">四层角色 × 功能/权限点 的默认授权矩阵 · 与「前台功能管理」同源</div></div></div>
      <RoleMatrix cfg={cfg} setCfg={setCfg} toast={toast} />
      <div style={{ marginTop: 14 }}><button className="v2-btn" onClick={save}>保存角色默认</button></div>
    </>
  );
}

/* ================= 回收站（软删除恢复：已下架智能体） ================= */
function RecycleBin({ toast }) {
  const [list, setList] = useState(null);
  const load = () => agentApi.searchAgents({ page: 1, size: 300, includeBuilding: 1, includeDisabled: 1 })
    .then((d) => setList(((d && d.records) || []).filter((a) => a.status !== 1)))
    .catch(() => setList([]));
  useEffect(() => { load(); }, []);
  if (!list) return (
    <>
      <div className="v2-page-head"><div><div className="v2-ph-title">回收站</div><div className="v2-ph-sub">已下架的智能体 · 可恢复或彻底删除</div></div></div>
      <TableSkeleton rows={6} />
    </>
  );
  const restore = async (a) => {
    try { await agentApi.updateAgent(a.id, { ...toAgentPayload(a), status: 1 }); toast(`已恢复「${a.name}」`); load(); }
    catch (e) { toast('恢复失败：' + e.message); }
  };
  const purge = async (a) => {
    if (!(await confirmDialog({ title: '彻底删除', text: `确认彻底删除「${a.name}」？删除后卡片从广场即时消失，不可恢复。`, okText: '删除', danger: true }))) return;
    try { await agentApi.deleteAgent(a.id); toast('已删除'); load(); } catch (e) { toast('删除失败：' + e.message); }
  };
  return (
    <>
      <div className="v2-page-head"><div><div className="v2-ph-title">回收站</div><div className="v2-ph-sub">已下架的智能体 · 共 {list.length} 个 · 可恢复或彻底删除</div></div></div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th>图标</th><th>名称</th><th>分类</th><th>描述</th><th style={{ textAlign: 'right' }}>访问</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            {list.map((a) => (
              <tr key={a.id}>
                <td><span className="v2-ag-ic"><AgentAvatar agent={a} size={30} /></span></td>
                <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{a.name}</td>
                <td><span className="v2-tag blue">{a.categoryName}</span></td>
                <td style={{ whiteSpace: 'nowrap' }}>{a.ownerUserId != null ? <span>{a.ownerName || ('用户#' + a.ownerUserId)}<span className="v2-tag mid" style={{ marginLeft: 4 }}>用户自建</span></span> : <span style={{ color: 'var(--p-t4)' }}>官方</span>}</td>
                <td style={{ whiteSpace: 'normal', maxWidth: 180 }}>{(a.kbNames && a.kbNames.length) ? a.kbNames.map((n, i) => <span key={i} className="v2-tag mid" style={{ margin: '2px 4px 2px 0', display: 'inline-block' }}>{n}</span>) : <span style={{ color: 'var(--p-t4)' }}>—</span>}</td>
                <td>{a.ownerUserId == null ? <span style={{ color: 'var(--p-t4)' }}>官方</span> : (() => { const ps = a.publishStatus || 'published'; const map = { private: ['mid', '仅自己'], pending: ['mid', '待审核'], published: ['ok', '已上架'], rejected: ['red', '已驳回'] }; const [cls, lb] = map[ps] || ['mid', ps]; return <span className={`v2-tag ${cls}`}>{lb}</span>; })()}</td>
                <td style={{ whiteSpace: 'normal', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }} title={a.description || ''}>{a.description}</td>
                <td className="num" style={{ textAlign: 'right' }}>{(a.visitCount || 0).toLocaleString()}</td>
                <td><span className="v2-tag off">已下架</span></td>
                <td>
                  <button className="v2-link" onClick={() => restore(a)}>恢复</button>
                  <button className="v2-link danger" onClick={() => purge(a)}>彻底删除</button>
                </td>
              </tr>
            ))}
            {!list.length && (
              <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                  <Icon name="folder" size={36} style={{ color: '#C9D6E8' }} />
                  <div style={{ fontSize: 13 }}>回收站为空</div>
                </div>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="v2-notice warn" style={{ marginTop: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span>
        <span>「下架」即进入回收站：广场不展示、数据完整保留，可随时恢复；「彻底删除」不可恢复。</span>
      </div>
    </>
  );
}

/* ================= 配置备份（sys_config 全量导出/导入） ================= */
function BackupPage({ toast }) {
  const [list, setList] = useState(null);
  const load = () => configApi.listConfigs()
    .then((d) => setList(Array.isArray(d) ? d : (d?.records || [])))
    .catch(() => { setList([]); toast('加载失败'); });
  useEffect(() => { load(); }, []);
  const download = (name, text) => {
    const b = new Blob([text], { type: 'application/json;charset=utf-8' });
    const u = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u);
  };
  const exp = async () => {
    try {
      const d = await configApi.listConfigs();
      const arr = Array.isArray(d) ? d : (d?.records || []);
      const obj = {};
      arr.forEach((c) => { obj[c.configKey] = c.configValue; });
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T-]/g, '').slice(0, 12);
      download(`ai中台-配置备份-${stamp}.json`, JSON.stringify(obj, null, 2));
      toast(`已导出 ${arr.length} 项配置`);
    } catch (e) { toast('导出失败：' + e.message); }
  };
  const imp = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    e.target.value = '';
    let obj;
    try { obj = JSON.parse(await f.text()); } catch { toast('文件不是合法 JSON'); return; }
    const keys = Object.keys(obj || {});
    if (!keys.length) { toast('没有可导入的配置项'); return; }
    if (!(await confirmDialog({ title: '导入配置', text: `确认导入 ${keys.length} 项配置？将覆盖同名配置项（功能注册表、数据权限、大模型等），可能影响前台，请确认后再操作。`, okText: '导入', danger: true }))) return;
    try {
      let n = 0;
      for (const k of keys) { await configApi.updateConfig(k, obj[k]); n += 1; }
      toast(`已导入 ${n} 项配置，前台刷新后生效`);
      load();
    } catch (err) { toast('导入失败：' + err.message); }
  };
  return (
    <>
      <div className="v2-page-head"><div><div className="v2-ph-title">配置备份</div><div className="v2-ph-sub">系统配置（sys_config）的一键导出与导入恢复</div></div></div>
      <div className="v2-card" style={{ maxWidth: 760 }}>
        <div className="ct">备份与恢复</div>
        <div className="cs">导出全部系统配置为 JSON 备份；导入备份文件可批量恢复同名配置项</div>
        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
          <button className="v2-btn" onClick={exp} disabled={!list}>导出全部配置</button>
          <label className="v2-btn ghost" style={{ cursor: 'pointer' }}>
            导入备份文件
            <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={imp} />
          </label>
          <span style={{ alignSelf: 'center', fontSize: 12, color: 'var(--p-t4)' }}>当前共 {list ? list.length : '—'} 项配置</span>
        </div>
      </div>
      <div className="v2-notice warn" style={{ marginTop: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span>
        <span>导出的备份文件包含大模型密钥等敏感配置，请妥善保管、勿外传。导入为覆盖式，建议先导出当前配置留底。</span>
      </div>
    </>
  );
}

/* ================= 用户批量导入/导出 ================= */
function exportUsersCsv(rows) {
  const all = rows || [];
  const cell = (s) => { s = s == null ? '' : String(s); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = ['用户名,昵称,角色'];
  all.forEach((u) => lines.push(['\t' + (u.username || ''), cell(u.nickname || ''), cell(ROLE_LABELS[u.role] || u.role || '')].join(',')));
  const csv = '\uFEFF' + lines.join('\r\n');
  const b = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(b);
  const a = document.createElement('a'); a.href = url; a.download = '用户清单.csv'; a.click(); URL.revokeObjectURL(url);
}

function ImportUsersModal({ toast, onClose, onDone }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const tmpl = '用户名,昵称,角色,学院ID,初始密码\n2013070823,张三,user,,\n2013070824,李四,college_admin,3,\n';
  const dlTmpl = () => {
    const b = new Blob(['\uFEFF' + tmpl], { type: 'text/csv;charset=utf-8' });
    const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = '用户导入模板.csv'; a.click(); URL.revokeObjectURL(u);
  };
  const submit = async () => {
    const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) { toast('请粘贴数据'); return; }
    const rows = [];
    lines.forEach((ln, i) => {
      if (i === 0 && ln.indexOf('用户名') >= 0) return;
      const p = ln.split(',').map((s) => s.trim().replace(/^\t/, ''));
      if (!p[0]) return;
      rows.push({ username: p[0], nickname: p[1] || undefined, role: p[2] || undefined, collegeId: p[3] || undefined, password: p[4] || undefined });
    });
    if (!rows.length) { toast('没有解析到有效行'); return; }
    setBusy(true);
    try {
      const d = await userApi.importUsers(rows);
      setRes(d);
      toast(`导入完成：新建 ${d.created || 0} · 更新 ${d.updated || 0} · 跳过 ${d.skipped || 0}`);
    } catch (e) { toast('导入失败：' + e.message); }
    setBusy(false);
  };
  const created = res ? (res.results || []).filter((r) => r.initPassword) : [];
  return (
    <Modal title="批量导入用户" onClose={onClose}
      footer={res
        ? <button className="v2-btn" onClick={onDone}>完成</button>
        : <><button className="v2-btn ghost" onClick={onClose}>取消</button><button className="v2-btn" disabled={busy} onClick={submit}>{busy ? '导入中…' : '开始导入'}</button></>}>
      {!res ? (<>
        <div style={{ fontSize: 12.5, color: 'var(--p-t3)', marginBottom: 8, lineHeight: 1.7 }}>
          每行一个账号，逗号分隔：<b>用户名, 昵称, 角色, 学院ID, 初始密码</b>（后四项可留空：默认 普通用户 / 无学院 / 随机初始密码）。角色填 <code>user / college_admin / leader / admin</code>。已存在的用户名将<b>更新</b>昵称/角色/学院。
        </div>
        <div style={{ marginBottom: 8 }}><button className="v2-link" onClick={dlTmpl}>下载 CSV 模板</button></div>
        <textarea className="v2-fm-i" style={{ width: '100%', minHeight: 180, fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={tmpl} />
      </>) : (<>
        <div className="v2-notice ok"><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="check" size={15} /></span><span>新建 {res.created || 0} · 更新 {res.updated || 0} · 跳过 {res.skipped || 0}</span></div>
        {created.length > 0 && (
          <div className="v2-card" style={{ marginTop: 12 }}>
            <div className="ct">新建账号的初始密码</div>
            <div className="cs">请转交用户，本页不长期保留</div>
            <div style={{ marginTop: 8, fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12, lineHeight: 1.9 }}>
              {created.map((r) => <div key={r.username}>{r.username} / {r.initPassword}</div>)}
            </div>
          </div>
        )}
        {(res.results || []).some((r) => !r.ok) && (
          <div className="v2-notice warn" style={{ marginTop: 12 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span><span>跳过：{(res.results || []).filter((r) => !r.ok).map((r) => r.username + '（' + (r.msg || '') + '）').join('、')}</span></div>
        )}
      </>)}
    </Modal>
  );
}

/* ================= 仪表盘 ================= */
const WB_LABEL = { funding: '精准资助分析', safety: '学生安全分析', academic: '学业预警分析', mental: '学生心理健康关怀', employment: '就业工作台' };

function Dashboard({ go }) {
  const [st, setSt] = useState(null);
  const [loadedAt, setLoadedAt] = useState(null);
  const [users, setUsers] = useState(null);
  const [mcpTools, setMcpTools] = useState(84);
  const refresh = () => {
    setSt(null); setUsers(null);
    const adminTk = localStorage.getItem('admin_token');
    const adminHeaders = adminTk ? { Authorization: 'Bearer ' + adminTk } : {};
    Promise.all([
      fetch(`${API_BASE}/agents?size=300&includeBuilding=1&includeDisabled=1`, { headers: adminHeaders }).then((r) => r.json()),
      fetch(`${API_BASE}/categories`).then((r) => r.json()),
      fetch(`${API_BASE}/models?category=general&size=200`).then((r) => r.json()),
      fetch(`${API_BASE}/models?category=vertical&size=200`).then((r) => r.json()),
      userApi.listUsers({ page: 1, size: 200 }).catch(() => null),
      insightApi.usage().catch(() => null),
      configApi.getConfig('stats.mcp_tools').catch(() => null),
    ]).then(([a, c, g, v, us, iu, mc]) => {
      const agents = a.data?.records || [];
      // 智能体数量与分类分布只统计已上线（status=1 且非建设中），建设中仅在「运营健康度」分档体现
      const onlineAgents = agents.filter((x) => x.status === 1 && x.isBuilding !== 1);
      const models = [...(g.data?.records || []), ...(v.data?.records || [])];
      const catMap = new Map();
      onlineAgents.forEach((x) => {
        const e = catMap.get(x.categoryName) || { n: 0, v: 0 };
        e.n += 1; e.v += x.visitCount || 0;
        catMap.set(x.categoryName, e);
      });
      const provMap = new Map();
      models.forEach((m) => provMap.set(m.provider, (provMap.get(m.provider) || 0) + 1));
      setUsers(us ? (us.records || []).length : null);
      const mv = mc && mc.configValue != null ? parseInt(String(mc.configValue).trim(), 10) : NaN;
      if (!isNaN(mv)) setMcpTools(mv);
      setSt({
        agents: a.data?.total ?? agents.length,
        cats: (c.data || []).length,
        models: models.length,
        visits: agents.reduce((s2, x) => s2 + (x.visitCount || 0), 0),
        top: [...agents].sort((x, y) => (y.visitCount || 0) - (x.visitCount || 0)).slice(0, 8),
        online: onlineAgents.length,
        byCat: (c.data || []).map((cc) => ({ label: cc.label, n: onlineAgents.filter((x) => x.categoryName === cc.label).length, v: onlineAgents.filter((x) => x.categoryName === cc.label).reduce((s2, x) => s2 + (x.visitCount || 0), 0) })),
        building: agents.filter((x) => x.isBuilding === 1).length,
        rec: agents.filter((x) => x.status === 1 && x.isBuilding !== 1 && x.isRecommended === 1).length,
        on: agents.filter((x) => x.status === 1 && x.isBuilding !== 1).length,
        off: agents.filter((x) => x.status !== 1 && x.isBuilding !== 1).length,
        provs: (() => {
          const sorted = [...provMap.entries()].sort((x, y) => y[1] - x[1]);
          if (sorted.length <= 7) return sorted;
          const rest = sorted.slice(7).reduce((s2, [, v]) => s2 + v, 0);
          return rest > 0 ? [...sorted.slice(0, 7), ['其他', rest]] : sorted.slice(0, 7);
        })(),
        local: models.filter((m) => (m.tags || []).includes('本地部署')).length,
        insight: { rows: (iu && iu.rows) || [], total: (iu && iu.total) || 0 },
      });
      setLoadedAt(new Date());
    }).catch(() => setSt({ err: true }));
  };
  useEffect(() => { refresh(); }, []);
  if (!st) return (
    <>
      <div className="v2-page-head"><div><div className="v2-ph-title">仪表盘</div><div className="v2-ph-sub">平台核心数据概览 · 实时统计</div></div></div>
      <TableSkeleton kpis />
    </>
  );
  if (st.err) return <div className="v2-empty">数据加载失败 · <button className="v2-link" onClick={refresh}>重试</button></div>;
  const kpis = [
    { lb: '智能体', vl: st.online, cmp: `已上线口径 · 建设中 ${st.building} · 已下架 ${st.off}`, bar: 'var(--el-primary)', go: 'agents' },
    { lb: '累计访问', vl: st.visits, cmp: `推荐位 ${st.rec} 个`, bar: '#8B5CF6' },
    { lb: '模型', vl: st.models, cmp: `本地部署 ${st.local} 个`, bar: 'var(--p-accent)', go: 'models' },
    { lb: 'MCP 工具', vl: mcpTools, cmp: '锡锡导员 MCP · 全校服务', bar: '#F59E0B' },
    { lb: 'RAG 知识库', vl: st.kbLibs ?? 10, cmp: '制度库 · 知识检索', bar: 'var(--p-success)', go: 'agents' },
    { lb: '平台账号', vl: users ?? '—', cmp: '师生 + 管理 · 含 CAS 自动注册', bar: '#38BDF8', go: 'users' },
  ];
  const topMax = st.top[0]?.visitCount || 1;
  const catMax = Math.max(...st.byCat.map((x) => x.n), 1);
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">仪表盘</div><div className="v2-ph-sub">平台核心数据概览 · 实时统计{loadedAt ? ` · 更新于 ${loadedAt.toLocaleTimeString('zh-CN')}` : ''}</div></div>
        <button className="v2-btn ghost" onClick={refresh}><Icon name="back" size={14} style={{ transform: 'rotate(180deg)' }} /> 刷新数据</button>
      </div>
      <div className="v2-kpi-row" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
        {kpis.map((k) => (
          <div key={k.lb} className="v2-kpi" style={{ cursor: k.go ? 'pointer' : 'default', transition: 'box-shadow .15s' }} onClick={() => k.go && go(k.go)} onMouseEnter={(e) => k.go && (e.currentTarget.style.boxShadow = '0 4px 16px #1a31521a')} onMouseLeave={(e) => k.go && (e.currentTarget.style.boxShadow = 'none')}>
            <span className="bar" style={{ background: k.bar }} />
            <div className="lb">{k.lb}{k.go && <span style={{ fontSize: 10, color: 'var(--el-primary)', marginLeft: 6 }}>管理 →</span>}</div><div className="vl">{typeof k.vl === 'number' ? k.vl.toLocaleString() : k.vl}</div><div className="cmp">{k.cmp}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginTop: 16 }}>
        <div className="v2-card">
          <div className="ct">访问量 TOP8 智能体</div>
          <div className="cs">点击行直达编辑 · 按累计访问排序</div>
          {st.top.map((a) => (
            <div key={a.id} className="v2-hbar-row" style={{ cursor: 'pointer' }} onClick={() => go('agents')} title="前往智能体管理">
              <span className="v2-hbar-name">{a.name}</span>
              <div className="v2-hbar-track">
                <div style={{ width: `${(a.visitCount / topMax) * 100}%`, background: a.categoryKey === 'college' ? 'var(--p-success)' : 'var(--el-primary)' }} />
              </div>
              <span className="v2-hbar-val">{(a.visitCount || 0).toLocaleString()}</span>
            </div>
          ))}
        </div>
        <div className="v2-card">
          <div className="ct">智能体分类分布</div>
          <div className="cs">数量与占比</div>
          <AdminDonut data={st.byCat.filter((x) => x.n > 0).map((x) => [x.label, x.n])} unit=" 个" centerLabel="智能体" />
        </div>
        <div className="v2-card">
          <div className="ct">模型供应商构成</div>
          <div className="cs">本地部署 + 外部合作</div>
          <AdminDonut data={st.provs} unit=" 个" centerLabel="模型" />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14, marginTop: 14 }}>
        <div className="v2-card">
          <div className="ct">各分类：数量 × 访问量</div>
          <div className="cs">双指标对比 · 点击前往分类管理</div>
          {st.byCat.map((c) => (
            <div key={c.label} className="v2-hbar-row cat-align" style={{ cursor: 'pointer' }} onClick={() => go('categories')} title="前往分类管理">
              <span className="nm">{c.label}</span>
              <div className="v2-hbar-track">
                <div style={{ width: `${(c.n / catMax) * 100}%`, background: 'var(--p-secondary)' }} />
              </div>
              <span className="v2-hbar-val" title="访问量">{c.n} 个 · {c.v.toLocaleString()} 次</span>
            </div>
          ))}
        </div>
        <div className="v2-card">
          <div className="ct">运营健康度</div>
          <div className="cs">上架结构一览 · 推荐位 {st.rec} 个</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
            {[
              ['已上架', st.on, 'var(--p-success)', '广场可见，师生可直接使用'],
              ['建设中', st.building, '#F59E0B', '广场隐藏，后台可继续编辑'],
              ['已下架', st.off, '#94A3B8', '不对外展示，保留归档'],
            ].map(([lb, n, color, desc]) => (
              <div key={lb} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', borderRadius: 12, background: '#F8FAFD', border: '1px solid #EEF2F8' }}>
                <div style={{ width: 40, height: 40, borderRadius: 11, background: color + '1a', color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, flexShrink: 0 }}>{n}</div>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--aink)' }}>{lb}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 2 }}>{desc}</div>
                </div>
                <div style={{ marginLeft: 'auto', width: 90 }}>
                  <div style={{ height: 6, borderRadius: 3, background: '#EDF1F6', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${st.agents ? (n / st.agents) * 100 : 0}%`, background: color, borderRadius: 3 }} />
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--p-t4)', textAlign: 'right', marginTop: 3 }}>{st.agents ? Math.round((n / st.agents) * 100) : 0}% 占比</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14, marginTop: 14 }}>
        <div className="v2-card">
          <div className="ct">数据洞察使用排名</div>
          <div className="cs">各分析工作台累计访问次数 · 含资助 / 安全 / 学业 / 心理 / 就业</div>
          {(!st.insight || st.insight.rows.length === 0) ? (
            <div className="v2-empty" style={{ padding: 18 }}>暂无访问数据 —— 师生进入 AI 数据洞察工作台后此处自动统计</div>
          ) : (
            <>
              {st.insight.rows.map((r) => (
                <div key={r.workbench} className="v2-hbar-row">
                  <span className="v2-hbar-name">{WB_LABEL[r.workbench] || r.workbench}</span>
                  <div className="v2-hbar-track">
                    <div style={{ width: `${(r.n / (st.insight.rows[0].n || 1)) * 100}%`, background: 'var(--p-accent)' }} />
                  </div>
                  <span className="v2-hbar-val" title={'最近 ' + String(r.lastDate || '').slice(0, 10)}>{(r.n || 0).toLocaleString()} 次</span>
                </div>
              ))}
              <div style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 8 }}>累计 {st.insight.total.toLocaleString()} 次访问</div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/* ================= 智能体管理 ================= */
/* 只透传后端 AgentCreateDTO 认可的字段：列表对象里的 id / agentType / visitCount / categoryKey 等
   未知字段若回传，后端 Jackson 会抛 UnrecognizedProperty → 500。此处统一白名单收口。 */
const AGENT_DTO_KEYS = ['name', 'icon', 'description', 'detail', 'categoryId', 'externalUrl', 'isRecommended', 'isBuilding', 'sortOrder', 'status', 'tags', 'agentType', 'kbIds', 'suggest'];
const toAgentPayload = (o) => { const p = {}; AGENT_DTO_KEYS.forEach((k) => { if (o && o[k] !== undefined) p[k] = o[k]; }); return p; };
function AgentsAdmin({ toast }) {
  const [list, setList] = useState(null);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null); // {} 新增 / agent 编辑
  const [page, setPage] = useState(1);
  const [catF, setCatF] = useState('');
  const [stF, setStF] = useState('');   // '' 全部 | on 已上架 | building 建设中 | off 已下架
  const [recF, setRecF] = useState(''); // '' 全部 | 1 推荐 | 0 未推荐
  const [pvF, setPvF] = useState('');   // '' 全部 | pending 待审核 | private 仅自己 | published 已上架 | rejected 已驳回
  const [review, setReview] = useState(null); // { a, mode: 'approve' | 'reject' }
  const PAGE_SIZE = 15;
  const load = () => {
    const catId = (cats.find((c) => c.label === catF) || {}).id;
    agentApi.adminSearchAgents({
      page, size: PAGE_SIZE, includeBuilding: 1, includeDisabled: 1, adminView: 1,
      keyword: q || undefined, categoryId: catId, status: stF || undefined, recommend: recF || undefined,
      publishStatus: pvF || undefined,
    })
      .then((d) => setList(d || { records: [], total: 0 }))
      .catch((e) => { setList({ records: [], total: 0 }); toast('加载失败：' + e.message); });
  };
  useEffect(() => { catApi.listCategories().then(setCats).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, catF, stF, recF, pvF, q, cats]);
  const save = async (data) => {
    try {
      const payload = toAgentPayload(data);
      payload.tags = typeof data.tags === 'string' ? data.tags.split(/[,，]/).map((s) => s.trim()).filter(Boolean) : data.tags;
      if (!payload.agentType) payload.agentType = 'external';
      if (payload.agentType !== 'native-rag') { delete payload.kbIds; if (payload.agentType === 'external') payload.externalUrl = payload.externalUrl || ''; }
      if (data.id) await agentApi.updateAgent(data.id, payload);
      else await agentApi.createAgent(payload);
      toast(`已保存「${data.name}」`);
      setEdit(null); load();
    } catch (e) { toast('保存失败：' + e.message); }
  };
  const del = async (a) => {
    if (!(await confirmDialog({ title: '删除智能体', text: `确认删除「${a.name}」？删除后卡片从广场即时消失，不可恢复。`, okText: '删除', danger: true }))) return;
    try { await agentApi.deleteAgent(a.id); toast('已删除'); load(); } catch (e) { toast('删除失败：' + e.message); }
  };
  if (!list) return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">智能体管理</div><div className="v2-ph-sub">维护广场上的全部智能体</div></div>
      </div>
      <TableSkeleton rows={7} />
    </>
  );
  const rows = list.records || [];
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">智能体管理</div><div className="v2-ph-sub">维护广场上的全部智能体 · 共 {list.total ?? rows.length} 个</div></div>
        <button className="v2-btn" onClick={() => setEdit({ isRecommended: 0, status: 1, sortOrder: 100, agentType: 'external' })}>＋ 新增智能体</button>
      </div>
      <div className="v2-filter-bar">
        <input className="v2-search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="搜索名称 / 描述 / 标签 / 分类" style={{ width: 230 }} />
        <Select value={catF} onChange={(v) => { setCatF(v); setPage(1); }} options={[{ value: '', label: '全部分类' }, ...cats.map((c) => ({ value: c.label, label: c.label }))]} />
        <Select value={stF} onChange={(v) => { setStF(v); setPage(1); }} options={[{ value: '', label: '全部状态' }, { value: 'on', label: '已上架' }, { value: 'building', label: '建设中' }, { value: 'off', label: '已下架' }]} />
        <Select value={recF} onChange={(v) => { setRecF(v); setPage(1); }} options={[{ value: '', label: '全部（推荐）' }, { value: '1', label: '仅推荐' }, { value: '0', label: '未推荐' }]} />
        <Select value={pvF} onChange={(v) => { setPvF(v); setPage(1); }} options={[{ value: '', label: '全部发布状态' }, { value: 'pending', label: '待审核' }, { value: 'published', label: '已上架（自建）' }, { value: 'private', label: '仅创建者可见' }, { value: 'rejected', label: '已驳回' }]} />
        {(catF || stF || recF || pvF || q) && <button className="v2-link" onClick={() => { setCatF(''); setStF(''); setRecF(''); setPvF(''); setQ(''); setPage(1); }}>清除筛选</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--p-t4)' }}>共 {list.total ?? rows.length} 个</span>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th>图标</th><th>名称</th><th>分类</th><th>创建者</th><th>绑定知识库</th><th>发布状态</th><th>描述</th><th style={{ textAlign: 'right' }}>访问</th><th>推荐</th><th>建设中</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td><span className="v2-ag-ic"><AgentAvatar agent={a} size={30} /></span></td>
                <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{a.name}{a.isBuilding === 1 && <span className="v2-tag mid" style={{ marginLeft: 6 }}>建设中</span>}</td>
                <td><span className="v2-tag blue">{a.categoryName}</span></td>
                <td style={{ whiteSpace: 'nowrap' }}>{a.ownerUserId != null ? <span>{a.ownerName || ('用户#' + a.ownerUserId)}<span className="v2-tag mid" style={{ marginLeft: 4 }}>用户自建</span></span> : <span style={{ color: 'var(--p-t4)' }}>官方</span>}</td>
                <td style={{ whiteSpace: 'normal', maxWidth: 180 }}>{(a.kbNames && a.kbNames.length) ? a.kbNames.map((n, i) => <span key={i} className="v2-tag mid" style={{ margin: '2px 4px 2px 0', display: 'inline-block' }}>{n}</span>) : <span style={{ color: 'var(--p-t4)' }}>—</span>}</td>
                <td>{a.ownerUserId == null ? <span style={{ color: 'var(--p-t4)' }}>官方</span> : (() => { const ps = a.publishStatus || 'published'; const map = { private: ['mid', '仅自己'], pending: ['mid', '待审核'], published: ['ok', '已上架'], rejected: ['red', '已驳回'] }; const [cls, lb] = map[ps] || ['mid', ps]; return <span className={`v2-tag ${cls}`}>{lb}</span>; })()}</td>
                <td style={{ whiteSpace: 'normal', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }} title={a.description || ''}>{a.description}</td>
                <td className="num" style={{ textAlign: 'right' }}>{(a.visitCount || 0).toLocaleString()}</td>
                <td><Switch on={a.isRecommended === 1} onChange={async (v) => { try { await agentApi.updateAgent(a.id, { ...toAgentPayload(a), isRecommended: v ? 1 : 0 }); load(); } catch (e) { toast('失败：' + e.message); } }} /></td>
                <td><Switch on={a.isBuilding === 1} title="建设中：广场不展示" onChange={async (v) => { try { await agentApi.updateAgent(a.id, { ...toAgentPayload(a), isBuilding: v ? 1 : 0 }); toast(v ? `「${a.name}」已标记为建设中，广场不再展示` : `「${a.name}」已上架广场`); load(); } catch (e) { toast('失败：' + e.message); } }} /></td>
                <td><span className={`v2-tag ${a.status === 1 ? 'ok' : 'off'}`}>{a.status === 1 ? '启用' : '停用'}</span></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {a.ownerUserId != null && a.publishStatus === 'pending' && (
                    <>
                      <button className="v2-link" onClick={() => setReview({ a, mode: 'approve' })}>通过</button>
                      <button className="v2-link danger" onClick={() => setReview({ a, mode: 'reject' })}>驳回</button>
                    </>
                  )}
                  <button className="v2-link" onClick={() => setEdit(a)}>编辑</button>
                  <button className="v2-link danger" onClick={() => del(a)}>删除</button>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={12} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                  <Icon name="spark" size={36} style={{ color: '#C9D6E8' }} />
                  <div style={{ fontSize: 13 }}>没有匹配的智能体{(q || catF || stF || recF || pvF) ? '，试试调整筛选条件' : ''}</div>
                </div>
              </td></tr>
            )}
          </tbody>
        </table>
        <div className="v2-tbl-foot"><span>共 {list.total ?? rows.length} 个智能体</span><Pager page={page} total={list.total ?? rows.length} size={PAGE_SIZE} onPage={setPage} /></div>
      </div>
      <div className="v2-notice warn" style={{ marginTop: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span>
        <span>临时下线智能体优先使用「停用」而非「删除」——停用可随时恢复，配置完整保留。删除后卡片从广场即时消失，不可恢复。</span>
      </div>
      {edit && <AgentModal agent={edit} cats={cats} onClose={() => setEdit(null)} onSave={save} />}
      {review && <ReviewModal agent={review.a} cats={cats} mode={review.mode} toast={toast} onClose={() => setReview(null)} onDone={() => { setReview(null); load(); }} />}
    </>
  );
}

function ReviewModal({ agent, cats, mode, onClose, onDone, toast }) {
  const [note, setNote] = useState('');
  const [catId, setCatId] = useState(agent.categoryId || (cats[0] && cats[0].id) || '');
  const approve = mode === 'approve';
  const reqCollegeScope = agent.submitScopeType === 'college';
  const [scopeType, setScopeType] = useState(reqCollegeScope ? 'college' : 'all');
  const applicantCollegeName = agent.submitScopeCollegeName || agent.ownerCollegeName || '';
  const canNarrowCollege = !!(agent.ownerCollegeId || agent.ownerCollegeName);
  const scopeOptions = reqCollegeScope
    ? [{ value: 'college', label: `仅本学院${applicantCollegeName ? `（${applicantCollegeName}）` : ''}` }]
    : [
        { value: 'all', label: '全校公开' },
        ...(canNarrowCollege ? [{ value: 'college', label: `仅本学院${agent.ownerCollegeName ? `（${agent.ownerCollegeName}）` : ''}` }] : []),
      ];
  const finalScopeLabel = scopeType === 'college'
    ? `仅本学院${applicantCollegeName ? `（${applicantCollegeName}）` : ''}`
    : '全校公开';
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!approve && !note.trim()) { toast('驳回必须填写原因'); return; }
    setBusy(true);
    try {
      await agentApi.reviewAgent(agent.id, { approve, note: note.trim() || undefined, categoryId: approve ? (Number(catId) || undefined) : undefined, scopeType: approve ? scopeType : undefined });
      toast(approve ? `已通过「${agent.name}」，已上架广场（${finalScopeLabel}）` : `已驳回「${agent.name}」`);
      onDone();
    } catch (e) { toast('操作失败：' + e.message); setBusy(false); }
  };
  return (
    <Modal title={(approve ? '通过审核' : '驳回申请') + ' · ' + agent.name} onClose={onClose}
      footer={<>
        <button className="v2-btn ghost" onClick={onClose}>取消</button>
        <button className={`v2-btn${approve ? '' : ' danger'}`} disabled={busy} onClick={submit}>{approve ? '确认通过并上架' : '确认驳回'}</button>
      </>}>
      <div className="review-apply">
        <div className="ra-h">上架申请信息（创建者填写）</div>
        <div className="ra-row"><span className="ra-k">上架说明</span><div className="ra-v">{agent.submitReason || '（未填写）'}</div></div>
        <div className="ra-row"><span className="ra-k">适用对象与场景</span><div className="ra-v">{agent.submitAudience || '（未填写）'}</div></div>
        <div className="ra-row"><span className="ra-k">申请分类</span><div className="ra-v">{agent.categoryName ? <span className="v2-tag blue">{agent.categoryName}</span> : <span style={{ color: 'var(--p-t4)' }}>（未选择）</span>}</div></div>
        <div className="ra-row"><span className="ra-k">申请开放范围</span><div className="ra-v">{reqCollegeScope ? <span className="v2-tag mid">仅本学院{agent.submitScopeCollegeName ? `（${agent.submitScopeCollegeName}）` : ''}</span> : <span className="v2-tag blue">全校公开</span>}</div></div>
        <div className="ra-row"><span className="ra-k">公开内容承诺</span><div className="ra-v">{agent.submitCommit === 1 ? <span className="v2-tag ok">已确认不含敏感/隐私信息，知悉通过后开放范围内用户可检索绑定知识库</span> : <span className="v2-tag off">未确认</span>}</div></div>
      </div>
      <div className="v2-notice" style={{ marginBottom: 12 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
        <span>{approve
          ? (scopeType === 'college'
              ? `通过后该智能体仅面向${applicantCollegeName || '创建者所在学院'}开放：同学院登录用户可见可用，并可检索其绑定的知识库内容；请确认这些知识库适合在该范围内公开。`
              : '通过后该智能体将上架广场，所有登录用户可见可用，并可检索其绑定的知识库内容；请确认这些知识库适合公开。')
          : '驳回后创建者会看到驳回原因，可修改后重新提交。'}</span>
      </div>
      {approve && (agent.kbNames || []).length > 0 && (
        <div className="v2-notice warn" style={{ marginBottom: 12 }}>
          <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span>
          <span>绑定知识库：{agent.kbNames.join('、')}。通过后这些内容将随智能体对{scopeType === 'college' ? '同学院登录用户' : '登录用户'}开放检索。</span>
        </div>
      )}
      {approve && (
        <div className="v2-fm-row">
          <span className="v2-fm-label req">开放范围</span>
          <div className="v2-fm-body">
            <Select value={scopeType} onChange={setScopeType} options={scopeOptions} style={{ width: '100%' }} />
            <div className="v2-fm-hint">
              {reqCollegeScope
                ? '申请人仅申请「仅本学院」开放，审批不能扩大为全校公开'
                : (canNarrowCollege
                    ? `可保持全校公开，或缩小为仅创建者所在学院（${agent.ownerCollegeName || '本学院'}）开放`
                    : '创建者未归属学院，只能按全校公开上架')}
              {approve && ` · 当前审批结果：${finalScopeLabel}`}
            </div>
          </div>
        </div>
      )}
      {approve && (
        <div className="v2-fm-row">
          <span className="v2-fm-label req">分类</span>
          <div className="v2-fm-body">
            <Select value={catId} onChange={(v) => setCatId(Number(v))} options={cats.map((c) => ({ value: c.id, label: c.label }))} style={{ width: '100%' }} />
            <div className="v2-fm-hint">默认采用申请人选择的分类，可在此调整确认</div>
          </div>
        </div>
      )}
      <div className="v2-fm-row">
        <span className={`v2-fm-label${approve ? '' : ' req'}`}>{approve ? '意见' : '驳回原因'}</span>
        <div className="v2-fm-body">
          <textarea className="v2-fm-i" rows={3} style={{ width: '100%' }} value={note} onChange={(e) => setNote(e.target.value)} placeholder={approve ? '选填，给创建者的说明' : '必填，说明驳回原因与修改建议'} />
        </div>
      </div>
    </Modal>
  );
}

function AgentModal({ agent, cats, onClose, onSave }) {
  const [f, setF] = useState({ ...agent, agentType: agent.agentType || 'external', tags: Array.isArray(agent.tags) ? agent.tags.join(',') : (agent.tags || '') });
  const [kbs, setKbs] = useState([]);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const cat = cats.find((c) => c.label === agent.categoryName) || cats[0];
  useEffect(() => { if (!f.categoryId && cat) set('categoryId', cat.id); }, [cat]);
  const sysType = (f.agentType || '').startsWith('native-') && f.agentType !== 'native-rag';
  const isRag = f.agentType === 'native-rag';
  useEffect(() => {
    if (!isRag) return;
    agentApi.getKbOptionsAdmin().then((d) => setKbs(Array.isArray(d) ? d : [])).catch(() => setKbs([]));
  }, [isRag]);
  const selIds = String(f.kbIds || '').split(',').map((x) => Number(x)).filter((x) => x > 0);
  const toggleKb = (id) => {
    const next = selIds.includes(id) ? selIds.filter((x) => x !== id) : [...selIds, id];
    set('kbIds', next.join(','));
  };
  return (
    <Modal title={agent.id ? '编辑智能体' : '新增智能体'} onClose={onClose}
      footer={<>
        <button className="v2-btn ghost" onClick={onClose}>取消</button>
        <button className="v2-btn" onClick={() => onSave(f)}>保存</button>
      </>}>
      <div className="v2-fm-row">
        <span className="v2-fm-label req">类型</span>
        <div className="v2-fm-body">
          {sysType ? (
            <div style={{ padding: '7px 0' }}>
              <span className="v2-tag blue">{f.agentType}</span>
              <span className="v2-fm-hint" style={{ display: 'inline-block', marginLeft: 8 }}>系统内置类型，保持不变</span>
            </div>
          ) : (
            <>
              <Select value={f.agentType || 'external'} onChange={(v) => set('agentType', v)} style={{ width: '100%' }}
                options={[{ value: 'external', label: '外部链接（点击跳转 externalUrl）' }, { value: 'native-rag', label: '知识库问答（native-rag，复用知识库检索与 [n] 引用）' }]} />
              <div className="v2-fm-hint">外部链接适合跳转已有系统；知识库问答需绑定「公开且已审核」的知识库</div>
            </>
          )}
        </div>
      </div>
      {isRag && (
        <div className="v2-fm-row">
          <span className="v2-fm-label req">绑定知识库</span>
          <div className="v2-fm-body">
            <div className="ma-kb-list" style={{ maxHeight: 160, overflow: 'auto', border: '1px solid var(--line, #e5e9f0)', borderRadius: 8 }}>
              {kbs.filter((k) => k.visibility === 'public' && k.status === 'ok').map((k) => (
                <div key={k.id} className={`ma-kb-row${selIds.includes(k.id) ? ' on' : ''}`} onClick={() => toggleKb(k.id)}>
                  <span className="ma-kb-main"><span className="ma-kb-name">{k.name}</span><span className="ma-kb-sub">公开 · 已审核</span></span>
                  <span className="ma-kb-count">{k.fileCount ?? 0} 文件</span>
                </div>
              ))}
              {!kbs.filter((k) => k.visibility === 'public' && k.status === 'ok').length && <div className="ma-kb-empty">暂无可绑定的公开已审核知识库</div>}
            </div>
            <div className="v2-fm-hint">仅「公开且已审核」的知识库可绑定到广场智能体 · 已选 {selIds.length} 个</div>
          </div>
        </div>
      )}
      {[
        ['名称', 'name', '智能体显示名称，建议带学院/业务前缀', true],
        ['描述', 'description', '一句话简介，显示在广场卡片上'],
        ['标签', 'tags', '逗号分隔，用于检索'],
      ].map(([lb, k, hint, req]) => (
        <div className="v2-fm-row" key={k}>
          <span className={`v2-fm-label${req ? ' req' : ''}`}>{lb}</span>
          <div className="v2-fm-body">
            <input className="v2-fm-i" value={f[k] || ''} onChange={(e) => set(k, e.target.value)} placeholder={hint} />
          </div>
        </div>
      ))}
      <div className="v2-fm-row">
        <span className="v2-fm-label">图标</span>
        <div className="v2-fm-body">
          <IconPicker kind="icon" value={f.icon || ''} onChange={(v) => set('icon', v)} />
          <div style={{ fontSize: 11, color: 'var(--p-t4)', marginTop: 6 }}>当前：{f.icon ? `「${f.icon}」` : '未选择（保存后按分类默认图标显示）'}</div>
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">分类</span>
        <div className="v2-fm-body">
          <Select value={f.categoryId || ''} onChange={(v) => set('categoryId', Number(v))} options={cats.map((c) => ({ value: c.id, label: c.label }))} style={{ width: '100%' }} />
        </div>
      </div>
      {!isRag && (
        <div className="v2-fm-row">
          <span className="v2-fm-label">外部链接</span>
          <div className="v2-fm-body">
            <input className="v2-fm-i" value={f.externalUrl || ''} onChange={(e) => set('externalUrl', e.target.value)} placeholder="填写后点击卡片将跳转外部链接" />
          </div>
        </div>
      )}
      <div className="v2-fm-row">
        <span className="v2-fm-label">推荐问题</span>
        <div className="v2-fm-body">
          <input className="v2-fm-i" value={f.suggest || ''} onChange={(e) => set('suggest', e.target.value)} placeholder="多个推荐问题用 | 分隔，展示在对话页" />
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">推荐</span>
        <div className="v2-fm-body"><div style={{ padding: '7px 0' }}><Switch on={f.isRecommended === 1} onChange={(v) => set('isRecommended', v ? 1 : 0)} /><span className="v2-fm-hint" style={{ display: 'inline-block', marginLeft: 9 }}>开启后在广场优先展示</span></div></div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">建设中</span>
        <div className="v2-fm-body"><div style={{ padding: '7px 0' }}><Switch on={f.isBuilding === 1} onChange={(v) => set('isBuilding', v ? 1 : 0)} /><span className="v2-fm-hint" style={{ display: 'inline-block', marginLeft: 9 }}>开启后智能体广场不展示该智能体（后台仍可见可编辑），建设完成关闭即可上架</span></div></div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">排序</span>
        <div className="v2-fm-body">
          <input className="v2-fm-i" type="number" style={{ width: 120 }} value={f.sortOrder ?? 100} onChange={(e) => set('sortOrder', Number(e.target.value))} />
          <div className="v2-fm-hint">数值越小排列越靠前</div>
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">启用</span>
        <div className="v2-fm-body"><div style={{ padding: '7px 0' }}><Switch on={f.status === 1} onChange={(v) => set('status', v ? 1 : 0)} /><span className="v2-fm-hint" style={{ display: 'inline-block', marginLeft: 9 }}>关闭后广场不显示该智能体</span></div></div>
      </div>
    </Modal>
  );
}

/* ================= 分类管理 ================= */
function CatsAdmin({ toast }) {
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const [q, setQ] = useState('');
  const [stF, setStF] = useState('');
  const load = () => catApi.listCategories().then((d) => setList(Array.isArray(d) ? d : d?.records || [])).catch((e) => { setList([]); toast('加载失败：' + e.message); });
  useEffect(() => { load(); }, []);
  const save = async (data) => {
    try {
      if (data.id) await catApi.updateCategory(data.id, data);
      else await catApi.createCategory(data);
      toast(`已保存「${data.label}」`); setEdit(null); load();
    } catch (e) { toast('保存失败：' + e.message); }
  };
  const del = async (c) => {
    if (!(await confirmDialog({ title: '删除分类', text: `确认删除分类「${c.label}」？`, okText: '删除', danger: true }))) return;
    try { await catApi.deleteCategory(c.id); toast('已删除'); load(); } catch (e) { toast('删除失败：' + e.message); }
  };
  if (!list) return (
    <>
      <div className="v2-page-head"><div><div className="v2-ph-title">分类管理</div><div className="v2-ph-sub">广场智能体的分类体系</div></div></div>
      <TableSkeleton rows={5} />
    </>
  );
  const kw = q.trim().toLowerCase();
  const filtered = list.filter((c) => {
    if (stF === 'on' && c.status !== 1) return false;
    if (stF === 'off' && c.status === 1) return false;
    if (kw && !((c.label || '') + (c.categoryKey || '') + (c.description || '')).toLowerCase().includes(kw)) return false;
    return true;
  });
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">分类管理</div><div className="v2-ph-sub">维护广场的分类标签 · 共 {filtered.length} 个分类</div></div>
        <button className="v2-btn" onClick={() => setEdit({ status: 1, sortOrder: 100 })}>＋ 新增分类</button>
      </div>
      <div className="v2-filter-bar">
        <input className="v2-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索名称 / Key / 描述" style={{ width: 230 }} />
        <Select value={stF} onChange={setStF} options={[{ value: '', label: '全部状态' }, { value: 'on', label: '已启用' }, { value: 'off', label: '已停用' }]} />
        {(q || stF) && <button className="v2-link" onClick={() => { setQ(''); setStF(''); }}>清除筛选</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--p-t4)' }}>共 {filtered.length} 个</span>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th>分类名称</th><th>Key</th><th>描述</th><th style={{ textAlign: 'right' }}>排序</th><th>启用</th><th>操作</th></tr></thead>
          <tbody>
            {filtered.map((c) => (
              <tr key={c.id}>
                <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{c.label}</td>
                <td style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12 }}>{c.categoryKey}</td>
                <td style={{ whiteSpace: 'normal', maxWidth: 320 }}>{c.description}</td>
                <td className="num" style={{ textAlign: 'right' }}>{c.sortOrder}</td>
                <td><Switch on={c.status === 1} onChange={async (v) => { try { await catApi.updateCategory(c.id, { ...c, status: v ? 1 : 0 }); load(); } catch (e) { toast('失败：' + e.message); } }} /></td>
                <td>
                  <button className="v2-link" onClick={() => setEdit(c)}>编辑</button>
                  <button className="v2-link danger" onClick={() => del(c)}>删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="v2-tbl-foot"><span>共 {filtered.length} 个分类</span></div>
      </div>
      {edit && (
        <Modal title={edit.id ? '编辑分类' : '新增分类'} onClose={() => setEdit(null)}
          footer={<><button className="v2-btn ghost" onClick={() => setEdit(null)}>取消</button><button className="v2-btn" onClick={() => save(edit)}>保存</button></>}>
          {[
            ['分类名称', 'label', '如：学生管理', true],
            ['分类 Key', 'categoryKey', '英文标识，如 student', true],
            ['描述', 'description', '分类说明'],
          ].map(([lb, k, hint, req]) => (
            <div className="v2-fm-row" key={k}>
              <span className={`v2-fm-label${req ? ' req' : ''}`}>{lb}</span>
              <div className="v2-fm-body"><input className="v2-fm-i" value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} placeholder={hint} /></div>
            </div>
          ))}
          <div className="v2-fm-row">
            <span className="v2-fm-label">排序</span>
            <div className="v2-fm-body"><input className="v2-fm-i" type="number" style={{ width: 120 }} value={edit.sortOrder ?? 100} onChange={(e) => setEdit({ ...edit, sortOrder: Number(e.target.value) })} /></div>
          </div>
          <div className="v2-fm-row">
            <span className="v2-fm-label">启用</span>
            <div className="v2-fm-body"><div style={{ padding: '7px 0' }}><Switch on={edit.status === 1} onChange={(v) => setEdit({ ...edit, status: v ? 1 : 0 })} /></div></div>
          </div>
        </Modal>
      )}
    </>
  );
}

/* ================= 模型管理 ================= */
/* ================= 价格雷达维护 ================= */
/* 价格库实时读写：前台 #/models/radar 读同一库；每日 02:10 自动快照累积趋势 */
function LlmPriceAdmin({ toast }) {
  const [list, setList] = useState(null);
  const [snaps, setSnaps] = useState([]);
  const [edit, setEdit] = useState(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const PAGE_SIZE = 20;
  const ah = (json) => { const h = { Authorization: 'Bearer ' + (localStorage.getItem('admin_token') || '') }; if (json) h['Content-Type'] = 'application/json'; return h; };
  const load = () => {
    const p = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
    if (q) p.set('keyword', q);
    fetch(`${API_BASE}/llm-price/admin/models?${p}`, { headers: ah() }).then((r) => r.json())
      .then((j) => setList(j.data || { records: [], total: 0 }))
      .catch(() => { setList({ records: [], total: 0 }); toast('加载失败'); });
  };
  const loadSnaps = () => fetch(`${API_BASE}/llm-price/admin/snapshots`, { headers: ah() }).then((r) => r.json()).then((j) => setSnaps(j.data || [])).catch(() => {});
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, q]);
  useEffect(() => { loadSnaps(); }, []);
  const save = async () => {
    const d = edit;
    const num = (v) => (v === '' || v == null ? null : Number(v));
    if (d.input === '' || d.output === '' || isNaN(Number(d.input)) || isNaN(Number(d.output))) { toast('输入价 / 输出价需为数字'); return; }
    try {
      const r = await fetch(`${API_BASE}/llm-price/admin/models/${d.id}`, { method: 'PUT', headers: ah(true), body: JSON.stringify({ name: d.name, vendor: d.vendor, context: d.context, input: num(d.input), output: num(d.output), cacheInput: num(d.cacheInput), scenarios: d.scenarios, bestFor: d.bestFor, note: d.note }) });
      const j = await r.json();
      if (j.code !== 200) throw new Error(j.message || '保存失败');
      toast(`已保存「${d.name}」· 前台实时生效`); setEdit(null); load();
    } catch (e) { toast('保存失败：' + e.message); }
  };
  const doSnap = async () => {
    setBusy(true);
    try {
      const r = await fetch(`${API_BASE}/llm-price/admin/snapshot`, { method: 'POST', headers: ah() });
      const j = await r.json();
      if (j.code !== 200) throw new Error(j.message || '快照失败');
      toast(j.data.inserted > 0 ? `今日快照已写入 ${j.data.inserted} 条` : '今日快照已存在（同日幂等）');
      setSnaps(j.data.snapshots || []);
    } catch (e) { toast('快照失败：' + e.message); }
    setBusy(false);
  };
  const rows = (list && list.records) || [];
  const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">价格雷达</div><div className="v2-ph-sub">维护「模型服务 · 价格雷达」价格库 · 改动前台实时生效 · 每日 02:10 自动快照累积趋势</div></div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input className="v2-fm-i" style={{ width: 220, flex: '0 0 auto', minWidth: 0 }} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="搜索模型 / 厂商…" />
          <button className="v2-btn" disabled={busy} onClick={doSnap}>{busy ? '快照中…' : '生成今日快照'}</button>
        </div>
      </div>
      <div className="v2-card" style={{ padding: '12px 16px', marginBottom: 14 }}>
        <div style={{ fontSize: 12.5, color: 'var(--p-t2)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontWeight: 600 }}>快照历史</span>
          {snaps.length === 0 ? <span style={{ color: 'var(--p-t4)' }}>暂无快照</span> : snaps.map((s) => <span key={s.date} className="v2-tag" style={{ background: 'var(--p-fill)', color: 'var(--p-t2)' }}>{s.date} · {s.count} 条</span>)}
        </div>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th>模型</th><th>厂商</th><th>上下文</th><th>输入价</th><th>输出价</th><th>缓存命中价</th><th>更新时间</th><th style={{ width: 70 }}>操作</th></tr></thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td style={{ fontWeight: 600 }}>{m.name}</td>
                <td>{m.vendor}</td>
                <td>{m.context || '—'}</td>
                <td style={mono}>{Number(m.input).toFixed(2)}</td>
                <td style={mono}>{Number(m.output).toFixed(2)}</td>
                <td style={mono}>{m.cacheInput == null ? '—' : Number(m.cacheInput).toFixed(2)}</td>
                <td style={{ color: 'var(--p-t3)' }}>{String(m.updatedAt || '').replace('T', ' ').slice(0, 16)}</td>
                <td><button className="v2-link" onClick={() => setEdit({ ...m, input: String(m.input), output: String(m.output), cacheInput: m.cacheInput == null ? '' : String(m.cacheInput) })}>编辑</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--p-t4)', padding: 24 }}>暂无价格条目</td></tr>}
          </tbody>
        </table>
        <div className="v2-tbl-foot"><span>共 {(list && list.total) || 0} 条价格 · 单位：元/百万 tokens</span><Pager page={page} total={(list && list.total) || 0} size={PAGE_SIZE} onPage={setPage} /></div>
      </div>
      {edit && (
        <Modal title={`编辑价格 · ${edit.name}`} onClose={() => setEdit(null)}
          footer={<><button className="v2-btn ghost" onClick={() => setEdit(null)}>取消</button><button className="v2-btn" onClick={save}>保存</button></>}>
          {[
            ['模型名称', 'name', ''],
            ['厂商', 'vendor', ''],
            ['上下文', 'context', '如 128K'],
            ['输入价(元/百万)', 'input', '如 0.15'],
            ['输出价(元/百万)', 'output', '如 1.50'],
            ['缓存命中价', 'cacheInput', '无则留空'],
            ['场景(逗号分隔)', 'scenarios', '如 通用问答,低价'],
            ['擅长说明', 'bestFor', ''],
            ['价格备注', 'note', '如 空闲价；高峰 2/8'],
          ].map(([lb, k, hint]) => (
            <div className="v2-fm-row" key={k}>
              <span className="v2-fm-label">{lb}</span>
              <div className="v2-fm-body"><input className="v2-fm-i" value={edit[k] == null ? '' : edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} placeholder={hint} /></div>
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}

function ModelsAdmin({ toast }) {
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [provF, setProvF] = useState('');
  const [typeF, setTypeF] = useState('');
  const [catF, setCatF] = useState('');
  const [provOptions, setProvOptions] = useState([]);
  const [dictTypes, setDictTypes] = useState([]);
  const PAGE_SIZE = 20;
  const load = () => {
    const p = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
    if (q) p.set('keyword', q);
    if (provF) p.set('provider', provF);
    if (typeF) p.set('type', typeF);
    if (catF) p.set('category', catF);
    fetch(`${API_BASE}/models?${p.toString()}`).then((r) => r.json())
      .then((j) => setList(j.data || { records: [], total: 0 }))
      .catch(() => { setList({ records: [], total: 0 }); toast('加载失败'); });
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, q, provF, typeF, catF]);
  // 下拉选项字典：单独取一次全量（不分页展示），保证筛选项覆盖全部模型
  useEffect(() => {
    fetch(`${API_BASE}/models?page=1&size=300`).then((r) => r.json()).then((j) => {
      const recs = j.data?.records || [];
      setProvOptions([...new Set(recs.map((m) => m.provider).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh')));
      setDictTypes([...new Set(recs.map((m) => m.type).filter(Boolean))]);
    }).catch(() => {});
  }, []);
  /* 类型下拉选项：字典类型 + 常用标准类型（与列表一致，避免手填口径不一） */
  const STD_TYPES = ['文本生成', '推理', '通用推理', '嵌入', 'Reranker', '多模态理解', '图片理解', '图片生成', '语音识别', '语音生成', '内容提取'];
  const typeOptions = [...new Set([...dictTypes, ...(edit && edit.type ? [edit.type] : []), ...STD_TYPES])];
  const save = async (data) => {
    try {
      if (data.id) await modelApi.updateModel(data.id, data);
      else await modelApi.createModel(data);
      toast(`已保存「${data.name}」`); setEdit(null); load();
    } catch (e) { toast('保存失败：' + e.message); }
  };
  const del = async (m) => {
    if (!(await confirmDialog({ title: '删除模型', text: `确认删除模型「${m.name}」？`, okText: '删除', danger: true }))) return;
    try { await modelApi.deleteModel(m.id); toast('已删除'); load(); } catch (e) { toast('删除失败：' + e.message); }
  };
  if (!list) return (
    <>
      <div className="v2-page-head"><div><div className="v2-ph-title">模型管理</div><div className="v2-ph-sub">维护「模型服务」页向师生展示的模型条目</div></div></div>
      <TableSkeleton rows={6} />
    </>
  );
  const pageRows = list.records || [];
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">模型管理</div><div className="v2-ph-sub">维护「模型服务」页向师生展示的模型条目 · 共 {list.total ?? pageRows.length} 个</div></div>
        <button className="v2-btn" onClick={() => setEdit({ category: 'general' })}>＋ 新增模型</button>
      </div>
      <div className="v2-filter-bar">
        <input className="v2-search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="搜索名称 / 供应商 / 类型 / 描述" style={{ width: 240 }} />
        <Select value={provF} onChange={(v) => { setProvF(v); setPage(1); }} options={[{ value: '', label: '全部供应商' }, ...provOptions.map((p) => ({ value: p, label: p }))]} />
        <Select value={typeF} onChange={(v) => { setTypeF(v); setPage(1); }} options={[{ value: '', label: '全部类型' }, ...typeOptions.map((t) => ({ value: t, label: t }))]} />
        <Select value={catF} onChange={(v) => { setCatF(v); setPage(1); }} options={[{ value: '', label: '全部类别' }, { value: 'general', label: '通用模型' }, { value: 'vertical', label: '垂类模型' }]} />
        {(q || provF || typeF || catF) && <button className="v2-link" onClick={() => { setQ(''); setProvF(''); setTypeF(''); setCatF(''); setPage(1); }}>清除筛选</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--p-t4)' }}>共 {list.total ?? pageRows.length} 个</span>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th>模型名称</th><th>供应商</th><th>类型</th><th>描述</th><th>分类</th><th style={{ width: 70 }}>建设中</th><th>操作</th></tr></thead>
          <tbody>
            {pageRows.map((m) => (
              <tr key={m.id}>
                <td style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12, color: 'var(--aink)', fontWeight: 500 }}>{m.name}{(m.tags || []).includes('建设中') && <span className="v2-tag mid" style={{ marginLeft: 6 }}>建设中</span>}</td>
                <td>{m.provider}</td>
                <td><span className="v2-tag blue">{m.type}</span></td>
                <td style={{ whiteSpace: 'normal', maxWidth: 320 }}>{m.description}</td>
                <td><span className={`v2-tag ${m.category === 'vertical' ? 'mid' : 'blue'}`}>{m.category === 'vertical' ? '垂类' : '通用'}</span></td>
                <td><Switch on={(m.tags || []).includes('建设中')} title="建设中：模型服务页标记为建设中并沉底展示" onChange={async (v) => { try { const cur = m.tags || []; const tags = v ? [...cur.filter((t) => t !== '建设中'), '建设中'] : cur.filter((t) => t !== '建设中'); await modelApi.updateModel(m.id, { ...m, tags }); toast(v ? `「${m.name}」已标记为建设中` : `「${m.name}」已取消建设中`); load(); } catch (e) { toast('失败：' + e.message); } }} /></td>
                <td>
                  <button className="v2-link" onClick={() => setEdit(m)}>编辑</button>
                  <button className="v2-link danger" onClick={() => del(m)}>删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="v2-tbl-foot"><span>共 {list.total ?? pageRows.length} 个模型 · 实际调用配置在『系统设置 → 大模型配置』</span><Pager page={page} total={list.total ?? pageRows.length} size={PAGE_SIZE} onPage={setPage} /></div>
      </div>
      {edit && (
        <Modal title={edit.id ? '编辑模型' : '新增模型'} onClose={() => setEdit(null)}
          footer={<><button className="v2-btn ghost" onClick={() => setEdit(null)}>取消</button><button className="v2-btn" onClick={() => save(edit)}>保存</button></>}>
          {[
            ['模型名称', 'name', '如 deepseek-v4-flash', true],
            ['供应商', 'provider', '如 震泽 / 无锡职大', true],
            ['类型', 'type', '如 文本生成 / 推理 / 嵌入'],
            ['描述', 'description', '对外展示的说明'],
            ['标签(逗号分隔)', 'tags', '如 云端模型,本地部署,默认'],
            ['体验地址', 'tryoutUrl', '如 http://10.50.76.8:8080/qa · 填写后前台点击卡片直接跳转，留空则显示 API 说明'],
          ].map(([lb, k, hint, req]) => (
            <div className="v2-fm-row" key={k}>
              <span className={`v2-fm-label${req ? ' req' : ''}`}>{lb}</span>
              <div className="v2-fm-body">{k === 'type' ? (
                <Select value={edit.type || ''} onChange={(v) => setEdit({ ...edit, type: v })} options={[{ value: '', label: '请选择类型' }, ...typeOptions.map((o) => ({ value: o, label: o }))]} style={{ width: '100%' }} />
              ) : (
                <input className="v2-fm-i" value={typeof edit[k] === 'string' ? edit[k] : (Array.isArray(edit[k]) ? edit[k].join(',') : '')} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} placeholder={hint} />
              )}</div>
            </div>
          ))}
          <div className="v2-fm-row">
            <span className="v2-fm-label">图标</span>
            <div className="v2-fm-body">
              <IconPicker kind="logo" value={edit.iconUrl || ''} onChange={(v) => setEdit({ ...edit, iconUrl: v })} />
              <div style={{ fontSize: 11, color: 'var(--p-t4)', marginTop: 6 }}>当前：{edit.iconUrl ? '已选择' : '未选择（前台按名称/供应商自动匹配）'}</div>
            </div>
          </div>
          <div className="v2-fm-row">
            <span className="v2-fm-label">分类</span>
            <div className="v2-fm-body">
              <Select value={edit.category || 'general'} onChange={(v) => setEdit({ ...edit, category: v })} options={[{ value: 'general', label: '通用' }, { value: 'vertical', label: '垂类' }]} style={{ width: '100%' }} />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

/* ================= 用户管理 ================= */
const ROLE_LABELS = { admin: '平台管理员', leader: '校领导', college_admin: '学院管理员', user: '普通用户' };
const PERM_LABELS = {
  'chat.college': '本院锡锡对话',
  'chat.all': '全校锡锡对话',
  'insight.funding': '精准资助分析',
  'insight.safety': '学生安全分析',
  'insight.academic': '学业预警分析',
  'insight.mental': '心理健康关怀',
  'insight.export': '名单导出（Excel/CSV）',
  'teacher.form': '智能填报',
  'kb.use': '知识库中心',
  'kb.manage': '知识库管理（共享库）',
  'agent.create': '创建智能体（我的智能体）',
  'dev.entry': '智能体开发平台',
  'admin.dashboard': '使用统计（本院）',
  'admin.agent': '智能体管理',
  'admin.model': '模型管理',
  'admin.user': '用户与权限',
  'admin.config': '系统配置',
  'admin.file': '文件管理',
  'admin.log': '操作日志',
  'admin.industry': '行业资讯管理',
  'admin.xixi': '锡锡导员管理',
  'data.view': 'AI数据工场·查看',
  'data.manage': 'AI数据工场·管理',
};
const PERM_GROUPS = [
  { h: '数据查询', keys: ['chat.college', 'chat.all'] },
  { h: 'AI场景分析', keys: ['insight.funding', 'insight.safety', 'insight.academic', 'insight.mental', 'insight.export'] },
  { h: '工作台', keys: ['teacher.form', 'kb.use', 'agent.create', 'dev.entry'] },
];
const EXTRA_PERMS = [
  { key: 'data.view', label: 'AI数据工场·查看', desc: '查看数据集与版本（只读）' },
  { key: 'data.manage', label: 'AI数据工场·管理', desc: '接入/清洗/标注/导出与删除数据集' },
  { key: 'admin.dashboard', label: '后台·仪表盘', desc: '运营仪表盘、意见反馈、用量统计' },
  { key: 'admin.agent', label: '后台·智能体管理', desc: '智能体 / 分类 / 回收站' },
  { key: 'admin.model', label: '后台·模型服务', desc: '模型管理、价格雷达、大模型配置' },
  { key: 'admin.user', label: '后台·用户与权限', desc: '用户管理、角色权限、前台功能管理、企微仿真' },
  { key: 'admin.config', label: '后台·系统配置', desc: '基础配置、数据抓取、服务健康、算力、敏感词' },
  { key: 'admin.file', label: '后台·文件与客户端', desc: '文件管理、客户端安装包管理' },
  { key: 'admin.log', label: '后台·日志与对话', desc: '操作日志、登录日志、对话管理' },
  { key: 'admin.industry', label: '后台·行业资讯', desc: '行业资讯源 / 领域 / 内容管理' },
  { key: 'admin.xixi', label: '后台·锡锡导员', desc: '锡锡导员管理与票据' },
];

function UsersAdmin({ toast }) {
  const [list, setList] = useState(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [roleF, setRoleF] = useState('');
  const [colF, setColF] = useState('');
  const [stF, setStF] = useState('');
  const [colleges, setColleges] = useState([]);
  const [edit, setEdit] = useState(null); // {u, role, collegeId, perms:{}}
  const [impOpen, setImpOpen] = useState(false);
  const [usageToday, setUsageToday] = useState({}); // userId → {totalTokens, requests}
  const PAGE_SIZE = 20;
  const load = () => userApi.listUsers({
    page, size: PAGE_SIZE,
    keyword: q || undefined,
    role: roleF || undefined,
    college: colF === '__none__' ? 'none' : (colF || undefined),
    status: stF === '' ? undefined : (stF === 'on' ? 1 : 0),
  }).then((d) => setList(d || { records: [], total: 0 })).catch((e) => { setList({ records: [], total: 0 }); toast('加载失败：' + e.message); });
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, q, roleF, colF, stF]);
  useEffect(() => {
    fetch(`${API_BASE}/colleges`).then((r) => r.json()).then((j) => setColleges(j.data || [])).catch(() => {});
  }, []);
  useEffect(() => {
    const ids = ((list && list.records) || []).map((u) => u.id);
    if (!ids.length) { setUsageToday({}); return; }
    const tk = localStorage.getItem('admin_token') || localStorage.getItem('user_token');
    fetch(`${API_BASE}/admin/quota/usage/today?ids=${ids.join(',')}`, { headers: tk ? { Authorization: 'Bearer ' + tk } : {} })
      .then((r) => r.json())
      .then((j) => { const m = {}; ((j && j.data) || []).forEach((r) => { m[r.userId] = r; }); setUsageToday(m); })
      .catch(() => setUsageToday({}));
  }, [list]);
  const toggle = async (u) => {
    try { await userApi.updateUserStatus(u.id, u.status === 1 ? 0 : 1); toast(u.status === 1 ? `已禁用「${u.nickname || u.username}」` : `已启用「${u.nickname || u.username}」`); load(); } catch (e) { toast('失败：' + e.message); }
  };
  const reset = async (u) => {
    if (!(await confirmDialog({ title: '重置密码', text: `确认重置「${u.nickname || u.username}」的密码？重置后请第一时间通知用户。`, okText: '重置', danger: true }))) return;
    const pwd = 'Wxit@' + Math.random().toString(36).slice(2, 8);
    try { await userApi.resetPassword(u.id, pwd); toast(`已重置，新初始密码：${pwd}（请通知用户）`); } catch (e) { toast('失败：' + e.message); }
  };
  const openEdit = (u) => {
    const emptyExtra = {};
    EXTRA_PERMS.forEach((p) => { emptyExtra[p.key] = false; });
    setEdit({ u, role: u.role || 'user', collegeId: u.collegeId ?? '', devEntry: undefined, kbManage: undefined, kbUse: undefined, agentCreate: undefined, extra: { ...emptyExtra }, extraInitial: { ...emptyExtra } });
    // 加载该用户当前权限（权限开关状态驱动；游客/失败按 false 处理不阻塞弹窗）
    userApi.getUserPerms(u.id)
      .then((perms) => {
        const arr = Array.isArray(perms) ? perms : [];
        const on = arr.includes('dev.entry');
        const kbOn = arr.includes('kb.manage');
        const kbUseOn = arr.includes('kb.use');
        const agentCreateOn = arr.includes('agent.create');
        const ex = {};
        EXTRA_PERMS.forEach((p) => { ex[p.key] = arr.includes(p.key); });
        setEdit((e) => e && e.u.id === u.id ? {
          ...e, devEntry: on, devEntryInitial: on, kbManage: kbOn, kbManageInitial: kbOn, kbUse: kbUseOn, kbUseInitial: kbUseOn,
          agentCreate: agentCreateOn, agentCreateInitial: agentCreateOn,
          extra: ex, extraInitial: { ...ex },
        } : e);
      })
      .catch(() => {
        const ex = {};
        EXTRA_PERMS.forEach((p) => { ex[p.key] = false; });
        setEdit((e) => e && e.u.id === u.id ? {
          ...e, devEntry: false, devEntryInitial: false, kbManage: false, kbManageInitial: false, kbUse: false, kbUseInitial: false,
          agentCreate: false, agentCreateInitial: false,
          extra: ex, extraInitial: { ...ex },
        } : e);
      });
  };
  const saveEdit = async () => {
    const { u, role, collegeId, devEntry, devEntryInitial, kbManage, kbManageInitial, kbUse, kbUseInitial, agentCreate, agentCreateInitial } = edit;
    const extra = edit.extra || {};
    const extraInitial = edit.extraInitial || {};
    try {
      await userApi.updateUser(u.id, {
        role,
        collegeId: collegeId === '' ? null : Number(collegeId),
      });
      // 权限有变化才写（避免普通老师无记录时也写一行 granted=0）
      if (devEntry !== undefined && devEntryInitial !== undefined && devEntry !== devEntryInitial) {
        await userApi.setUserPerm(u.id, 'dev.entry', devEntry);
      }
      if (kbManage !== undefined && kbManageInitial !== undefined && kbManage !== kbManageInitial) {
        await userApi.setUserPerm(u.id, 'kb.manage', kbManage);
      }
      if (kbUse !== undefined && kbUseInitial !== undefined && kbUse !== kbUseInitial) {
        await userApi.setUserPerm(u.id, 'kb.use', kbUse);
      }
      if (agentCreate !== undefined && agentCreateInitial !== undefined && agentCreate !== agentCreateInitial) {
        await userApi.setUserPerm(u.id, 'agent.create', agentCreate);
      }
      for (const p of EXTRA_PERMS) {
        if (extra[p.key] !== undefined && extraInitial[p.key] !== undefined && extra[p.key] !== extraInitial[p.key]) {
          await userApi.setUserPerm(u.id, p.key, extra[p.key]);
        }
      }
      toast(`已保存「${u.nickname || u.username}」的角色与权限`);
      setEdit(null);
      load();
    } catch (e) { toast('失败：' + e.message); }
  };
  if (!list) return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">用户管理</div><div className="v2-ph-sub">账号 · 四层角色 · 学院归属与细粒度权限</div></div>
      </div>
      <TableSkeleton rows={8} />
    </>
  );
  const collegeName = (id) => (colleges.find((c) => c.id === id) || {}).name || '—';
  const rows = list.records || [];
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">用户管理</div><div className="v2-ph-sub">账号 · 四层角色 · 学院归属与细粒度权限 · 共 {list.total ?? rows.length} 个</div></div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="v2-btn ghost" onClick={() => setImpOpen(true)}>批量导入</button>
          <button className="v2-btn ghost" onClick={() => exportUsersCsv(rows)}>导出 CSV</button>
        </div>
      </div>
      {impOpen && <ImportUsersModal toast={toast} onClose={() => setImpOpen(false)} onDone={() => { setImpOpen(false); load(); }} />}
      <div className="v2-filter-bar">
        <input className="v2-search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="搜索工号 / 姓名 / ID" style={{ width: 220 }} />
        <Select value={roleF} onChange={(v) => { setRoleF(v); setPage(1); }} options={[{ value: '', label: '全部角色' }, ...Object.entries(ROLE_LABELS).map(([k, v]) => ({ value: k, label: v }))]} />
        <Select value={colF} onChange={(v) => { setColF(v); setPage(1); }} options={[{ value: '', label: '全部学院' }, { value: '__none__', label: '未同步 / 未分配' }, ...colleges.map((c) => ({ value: String(c.id), label: c.name }))]} />
        <Select value={stF} onChange={(v) => { setStF(v); setPage(1); }} options={[{ value: '', label: '全部状态' }, { value: 'on', label: '启用' }, { value: 'off', label: '禁用' }]} />
        {(roleF || colF || stF || q) && <button className="v2-link" onClick={() => { setRoleF(''); setColF(''); setStF(''); setQ(''); setPage(1); }}>清除筛选</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--p-t4)' }}>共 {list.total ?? rows.length} 个</span>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th>ID</th><th>用户名</th><th>昵称</th><th>角色</th><th>学院</th><th>状态</th><th style={{ textAlign: 'right' }} title="今日 0 点起累计 tokens，广场 + 工作台合计（真实记账）">今日 tokens ⓘ</th><th>操作</th></tr></thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td className="num">{u.id}</td>
                <td style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12 }}>{u.username}</td>
                <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{u.nickname}</td>
                <td><span className={`v2-role ${['admin', 'leader', 'college_admin'].includes(u.role) ? u.role : 'user'}`}>{ROLE_LABELS[u.role] || u.role}</span></td>
                <td>{u.collegeId != null ? collegeName(u.collegeId) : <span style={{ color: 'var(--p-t4)' }} title="该账号尚未登录过，下次 CAS 登录时自动从数据中台同步学院归属">未同步</span>}</td>
                <td><span className={`v2-tag ${u.status === 1 ? 'ok' : 'off'}`}>{u.status === 1 ? '启用' : '禁用'}</span></td>
                <td className="num" style={{ textAlign: 'right' }}>{Number((usageToday[u.id] || {}).totalTokens || 0).toLocaleString()}</td>
                <td>
                  <button className="v2-link" onClick={() => openEdit(u)}>角色权限</button>
                  <button className="v2-link" onClick={() => toggle(u)}>{u.status === 1 ? '禁用' : '启用'}</button>
                  <button className="v2-link" onClick={() => reset(u)}>重置密码</button>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                  <Icon name="users" size={36} style={{ color: '#C9D6E8' }} />
                  <div style={{ fontSize: 13 }}>没有匹配的账号{(q || roleF || colF || stF) ? '，试试调整搜索或筛选条件' : ''}</div>
                </div>
              </td></tr>
            )}
          </tbody>
        </table>
        <div className="v2-tbl-foot">
          <span>首次 CAS 登录自动同步学院归属（数据中台口径） · CAS 账号密码随学校统一认证体系</span>
          <Pager page={page} total={list.total ?? rows.length} size={PAGE_SIZE} onPage={setPage} />
        </div>
      </div>

      {edit && (
        <div className="v2-modal-mask" onMouseDown={(e) => { if (e.target === e.currentTarget) setEdit(null); }}>
          <div className="v2-modal" style={{ width: 640 }}>
            <div className="v2-md-head"><div className="t">角色与权限 · {edit.u.nickname || edit.u.username}</div><button className="v2-md-close" onClick={() => setEdit(null)}>✕</button></div>
            <div className="v2-md-body">
              <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12.5, color: 'var(--p-t3)', marginBottom: 6 }}>角色</div>
                  <Select style={{ width: '100%' }} value={edit.role} onChange={(v) => setEdit({ ...edit, role: v })} options={Object.entries(ROLE_LABELS).map(([k, v]) => ({ value: k, label: v }))} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12.5, color: 'var(--p-t3)', marginBottom: 6 }}>学院</div>
                  <Select style={{ width: '100%' }} value={edit.collegeId} onChange={(v) => setEdit({ ...edit, collegeId: v })} options={[{ value: '', label: '未分配' }, ...colleges.map((c) => ({ value: c.id, label: c.name + (c.scopeAll === 1 ? '（数据范围=全校）' : '') }))]} />
                </div>
              </div>
              <div className="v2-scope-explain">
                <div className="h"><Icon name="info" size={15} /> 数据权限说明</div>
                <div className="b">
                  平台功能对所有登录用户开放，无需逐一授权。<b>数据范围由「学院」决定</b>：
                  <ul>
                    <li>选择具体学院（如机械工程学院）→ AI场景分析、学院锡锡等数据能力<b>仅限该学院</b>；</li>
                    <li>选择<b>「全校」</b> → 可查看全部学院的数仓数据（适用于校资助中心等面向全校的业务岗）；</li>
                    <li>「非学院机构」/未分配 → 不含学院数据。</li>
                  </ul>
                  保存后立即生效，用户下次登录即可按新范围使用。
                </div>
              </div>
            </div>
              {/* 知识库中心权限：入口 kb.use + 共享库管理 kb.manage（权限点，可按人加授/收回） */}
              <div className="v2-scope-explain" style={{ marginBottom: 14 }}>
                <div className="h"><Icon name="book" size={15} /> 知识库中心权限</div>
                <div className="b" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Switch on={!!edit.kbUse} onChange={(v) => setEdit({ ...edit, kbUse: v })} title="进入知识库中心（kb.use）" />
                  <div style={{ flex: 1 }}>
                    <b>进入知识库中心（kb.use）</b>
                    <div style={{ marginTop: 2 }}>
                      允许进入知识库中心，浏览公开知识库、检索与使用个人库。未开通者前台入口隐藏；此处逐人授权优先于角色默认。
                    </div>
                  </div>
                </div>
                <div className="b" style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
                  <Switch on={!!edit.kbManage} onChange={(v) => setEdit({ ...edit, kbManage: v })} title="知识库管理（共享库）" />
                  <div style={{ flex: 1 }}>
                    <b>知识库管理（kb.manage）</b>
                    <div style={{ marginTop: 2 }}>
                      允许创建公开库/部门库，并维护共享知识库中的文件（上传、重建索引、删除）。
                      未开通者仅可使用个人库与只读浏览公开库；此处逐人授权优先于角色默认。
                    </div>
                  </div>
                </div>
              </div>
              {/* 功能权限（申请开通制入口）：dev.entry 智能体开发平台 */}
              <div className="v2-scope-explain" style={{ marginBottom: 14 }}>
                <div className="h"><Icon name="code" size={15} /> 功能权限 · 申请开通制</div>
                <div className="b" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Switch on={!!edit.devEntry} onChange={(v) => setEdit({ ...edit, devEntry: v })} title="智能体开发平台" />
                  <div style={{ flex: 1 }}>
                    <b>智能体开发平台（dev.entry）</b>
                    <div style={{ marginTop: 2 }}>
                      开发平台实行申请开通制：老师由所在学院 / 部门向<b>信息化与数据服务中心</b>提出申请，
                      审核通过后在此勾选开通；未开通者平台入口不可用（有统一身份认证账号也不开放）。
                    </div>
                  </div>
                </div>
                <div className="b" style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
                  <Switch on={!!edit.agentCreate} onChange={(v) => setEdit({ ...edit, agentCreate: v })} title="创建智能体（agent.create）" />
                  <div style={{ flex: 1 }}>
                    <b>创建轻量知识库智能体（agent.create）</b>
                    <div style={{ marginTop: 2 }}>
                      允许在「我的智能体」中创建并管理自己的轻量知识库问答智能体（绑定知识库、复用检索与引用），
                      默认仅本人可用，提交审核通过后上架广场。未开通者前台入口隐藏；复杂工作流/工具编排请使用智能体开发平台。
                    </div>
                  </div>
                </div>
              </div>
              {/* 数据工场与后台管理权限：按人加授/收回（优先于角色默认） */}
              <div className="v2-scope-explain" style={{ marginBottom: 14 }}>
                <div className="h"><Icon name="sliders" size={15} /> 数据工场与后台管理权限</div>
                {EXTRA_PERMS.map((p) => (
                  <div key={p.key} className="b" style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
                    <Switch on={!!(edit.extra && edit.extra[p.key])}
                      onChange={(v) => setEdit({ ...edit, extra: { ...(edit.extra || {}), [p.key]: v } })}
                      title={p.label} />
                    <div style={{ flex: 1 }}>
                      <b>{p.label}</b>
                      <span style={{ marginLeft: 8, fontSize: 11.5, color: 'var(--p-t4)', fontFamily: 'ui-monospace,Menlo,monospace' }}>{p.key}</span>
                      <div style={{ marginTop: 2 }}>{p.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            <div className="v2-md-foot">
              <button className="v2-btn ghost" onClick={() => setEdit(null)}>取消</button>
              <button className="v2-btn" onClick={saveEdit}>保存</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ================= 锡锡导员管理 ================= */
function XixiAdmin({ toast }) {
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">锡锡导员管理</div><div className="v2-ph-sub">语音智能体平台（线上虚拟助手 + 线下实体终端）· 独立管理体系</div></div>
      </div>
      <div className="v2-card" style={{ display: 'flex', alignItems: 'center', gap: 22, marginBottom: 16 }}>
        <div style={{ width: 58, height: 58, borderRadius: 15, background: 'linear-gradient(135deg,#0c1a33,#2c5fa8)', color: '#e3c98a', fontSize: 26, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>锡</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--aink)' }}>锡锡导员管理平台</div>
          <div style={{ fontSize: 12.5, color: 'var(--p-t3)', marginTop: 4, lineHeight: 1.7, maxWidth: 640 }}>
            承载语音对话智能体、音色、设备与聊天记录管理。与 AI 中台账号体系独立，统一身份认证账号两边通用。点击下方按钮将自动携带票据跳转（60 秒一次性票据），无需二次登录。
          </div>
        </div>
        <button className="v2-btn lg" onClick={() => toast('正式版将携带票据跳转 http://210.28.144.49:8002/')}>前往锡锡导员管理平台 →</button>
      </div>
      <div className="v2-opgrid">
        {[
          ['plus', '添加智能体', '新建语音智能体并『配置角色』人设。'],
          ['spark', '音色克隆', '配置与克隆智能体的 TTS 音色。'],
          ['sliders', '声纹识别', '管理说话人声纹与免唤醒。'],
          ['dashboard', '设备管理', '线下实体终端的接入与绑定。'],
          ['book', '知识库', '维护制度与业务知识内容。'],
          ['chip', '模型配置', '语音链路 LLM / TTS 供应商设置。'],
          ['doclog', '参数字典', '运行参数与业务字典维护。'],
          ['search', '聊天记录', '回看终端与线上会话记录。'],
        ].map(([ic, t, d]) => (
          <div key={t} className="v2-op">
            <div className="ic"><Icon name={ic} size={22} /></div>
            <div className="t">{t}</div><div className="d">{d}</div>
          </div>
        ))}
      </div>
    </>
  );
}

/* ================= 大模型配置 ================= */
const PROVIDERS_KEY = 'llm.providers';
const KB_MODEL_KEYS = [
  ['kb.embed_base_url', '嵌入模型 API 地址', 'http://210.28.144.245:8014/v1'],
  ['kb.embed_model', '嵌入模型名称', 'qwen3-embedding-4b'],
  ['kb.rerank_base_url', '重排模型 API 地址', 'http://210.28.144.245:8015/v1'],
  ['kb.rerank_model', '重排模型名称', 'bge-reranker-v2-m3'],
];
function KbModelCard({ toast }) {
  // 文档解析服务（校园一体机）状态
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfHealth, setPdfHealth] = useState(null);
  useEffect(() => {
    configApi.getConfig('pdf.parse_url').then((r) => setPdfUrl((r && r.configValue) || '')).catch(() => {});
    fetch(`${API_BASE}/form/parse-service/health`, { headers: { Authorization: `Bearer ${localStorage.getItem('admin_token')}` } })
      .then((r) => r.json()).then((j) => setPdfHealth(j.data || null)).catch(() => setPdfHealth({ online: false }));
  }, []);
  const savePdf = async () => {
    try { await configApi.updateConfig('pdf.parse_url', pdfUrl || ''); toast('文档解析服务配置已保存'); }
    catch (e) { toast('保存失败：' + e.message); }
  };
  const [vals, setVals] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    try {
      const rs = await Promise.all(KB_MODEL_KEYS.map(([k]) => configApi.getConfig(k).catch(() => null)));
      const v = {};
      KB_MODEL_KEYS.forEach(([k, , dft], i) => {
        const raw = rs[i]?.configValue ?? rs[i];
        v[k] = (typeof raw === 'string' && raw.trim()) ? raw : dft;
      });
      setVals(v);
    } catch { setVals(Object.fromEntries(KB_MODEL_KEYS.map(([k, , dft]) => [k, dft]))); }
  };
  useEffect(() => { load(); }, []);
  const save = async () => {
    setBusy(true);
    try {
      await Promise.all(KB_MODEL_KEYS.map(([k]) => configApi.updateConfig(k, vals[k] || '')));
      toast('知识库检索模型配置已保存');
    } catch (e) { toast('保存失败：' + e.message); } finally { setBusy(false); }
  };
  if (!vals) return null;
  return (
    <div className="v2-card" style={{ marginTop: 14 }}>
      <div className="ct">知识库检索模型（校园一体机）</div>
      <div className="cs">知识库中心向量化与重排序所用的模型 · 与对话大模型相互独立 · 默认使用校园智算一体机</div>
      <div className="v2-kv-form" style={{ marginTop: 10 }}>
        {KB_MODEL_KEYS.map(([k, lb]) => (
          <div className="v2-kv-row" key={k}>
            <span className="k">{lb}</span>
            <span className="v"><input className="v2-fm-i" value={vals[k] || ''} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} /></span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
        <button className="v2-btn" disabled={busy} onClick={save}>{busy ? '保存中…' : '保存配置'}</button>
      </div>
      <div className="v2-notice warn" style={{ marginTop: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span>
        <span>嵌入模型与库内向量强绑定：更换嵌入模型后<b>必须对库内文件逐个「重建索引」</b>（维度须一致），否则检索失效；重排模型可随时切换，异常时自动回退向量相似度排序。</span>
      </div>
      <div style={{ height: 1, background: 'var(--p-line)', margin: '18px 0' }} />
      <div className="ct">文档解析服务（校园智算一体机）</div>
      <div className="cs">智能填报「上传文件自动回填」所用 · PDF 解析引擎（PyMuPDF）部署于一体机，中台经此地址调用；服务不可达时自动回退中台内置解析</div>
      <div className="v2-kv-form" style={{ marginTop: 10 }}>
        <div className="v2-kv-row">
          <span className="k">服务地址</span>
          <span className="v"><input className="v2-fm-i" value={pdfUrl} onChange={(e) => setPdfUrl(e.target.value)} placeholder="http://210.28.144.245:8016/parse" /></span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="v2-btn" onClick={savePdf}>保存配置</button>
        {pdfHealth && <span className={`v2-tag ${pdfHealth.online ? 'green' : 'red'}`}>{pdfHealth.online ? '服务在线' : '服务离线'}</span>}
        <span style={{ fontSize: 11.5, color: 'var(--p-t4)' }}>支持 PDF / Word / Excel 文本解析 · 扫描件需拍摄设备支持</span>
      </div>
    </div>
  );
}
function LlmAdmin({ toast }) {
  const [providers, setProviders] = useState(null);
  const [current, setCurrent] = useState(null);
  const [sel, setSel] = useState(null);
  const load = async () => {
    try {
      const [provVal, cur, key, model] = await Promise.all([
        configApi.getConfig(PROVIDERS_KEY).catch(() => null),
        configApi.getConfig('llm.base_url').catch(() => null),
        configApi.getConfig('llm.api_key').catch(() => null),
        configApi.getConfig('llm.model').catch(() => null),
      ]);
      let list = [];
      try { list = JSON.parse(provVal?.configValue || provVal || '[]'); } catch { list = []; }
      if (!Array.isArray(list)) list = [];
      setProviders(list);
      setSel(list[0] || null);
      setCurrent(cur ? { base_url: typeof cur === 'string' ? cur : cur?.configValue, api_key: typeof key === 'string' ? key : key?.configValue, model: typeof model === 'string' ? model : model?.configValue } : null);
    } catch (e) { setProviders([]); toast('加载失败：' + e.message); }
  };
  useEffect(() => { load(); }, []);
  const save = async (p) => {
    try {
      const next = providers.map((x) => (x.id === p.id ? p : x));
      await configApi.updateConfig(PROVIDERS_KEY, JSON.stringify(next));
      setProviders(next); toast(`已保存「${p.name}」`);
    } catch (e) { toast('保存失败：' + e.message); }
  };
  const add = async () => {
    const np = { id: Date.now(), name: '新供应商', type: 'DeepSeek', base_url: '', api_key: '', model: '' };
    const next = [...providers, np];
    await configApi.updateConfig(PROVIDERS_KEY, JSON.stringify(next));
    setProviders(next); setSel(np); toast('已添加，请填写配置');
  };
  const setCur = async (p) => {
    if (!p.api_key) { toast('请先填写该供应商的 API Key'); return; }
    try {
      await Promise.all([
        configApi.updateConfig('llm.base_url', p.base_url),
        configApi.updateConfig('llm.api_key', p.api_key),
        configApi.updateConfig('llm.model', p.model),
      ]);
      await fetch(`${import.meta.env.VITE_GATEWAY_BASE_URL || ''}/v1/admin/llm-config`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base_url: p.base_url, api_key: p.api_key, model: p.model }),
      }).catch(() => {});
      toast(`已切换为当前使用：${p.name}`); load();
    } catch (e) { toast('切换失败：' + e.message); }
  };
  const remove = async (p) => {
    if (!(await confirmDialog({ title: '删除供应商', text: `确认删除供应商「${p.name}」？`, okText: '删除', danger: true }))) return;
    const next = providers.filter((x) => x.id !== p.id);
    await configApi.updateConfig(PROVIDERS_KEY, JSON.stringify(next));
    setProviders(next); setSel(next[0] || null); toast('已删除');
  };
  if (!providers) return <div className="v2-loading">加载中…</div>;
  const curName = current && providers.find((p) => p.base_url === current.base_url && p.model === current.model);
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">大模型配置</div><div className="v2-ph-sub">平台调用的大模型供应商与密钥 · 当前生效 {curName ? curName.name + '（' + (current.model || '') + '）' : '未配置'}</div></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 14, alignItems: 'start' }}>
        <div className="v2-card" style={{ padding: 0, overflow: 'hidden' }}>
          {providers.map((p) => (
            <div key={p.id} className={`v2-menu-item${sel?.id === p.id ? ' active' : ''}`} style={{ margin: 0, borderRadius: 0, borderBottom: '1px solid #F3F6FA' }} onClick={() => setSel(p)}>
              <span className="ic"><Icon name="chip" /></span>{p.name}
              {curName?.id === p.id && <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--p-success)', fontWeight: 700 }}>当前生效</span>}
            </div>
          ))}
          <div className="v2-menu-item" style={{ color: 'var(--p-t3)', fontSize: 12.5 }} onClick={add}>＋ 添加自定义供应商</div>
        </div>
        {sel ? (
          <div className="v2-card">
            <div className="ct">{sel.name}</div>
            <div className="cs">{curName?.id === sel.id ? '当前生效供应商' : '备用供应商'} · 切换将影响全平台对话效果</div>
            <div className="v2-kv-form" style={{ marginTop: 10 }}>
              {[['供应商名称', 'name'], ['API 地址', 'base_url'], ['API 密钥', 'api_key'], ['默认模型', 'model']].map(([lb, k]) => (
                <div className="v2-kv-row" key={k}>
                  <span className="k">{lb}</span>
                  <span className="v"><input className="v2-fm-i" type={k === 'api_key' && sel[k] ? 'password' : 'text'} value={sel[k] || ''} onChange={(e) => setSel({ ...sel, [k]: e.target.value })} /></span>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button className="v2-btn" onClick={() => save(sel)}>保存配置</button>
              <button className="v2-btn ghost" onClick={() => setCur(sel)}>设为当前使用</button>
              <span style={{ flex: 1 }} />
              <button className="v2-btn ghost" style={{ color: 'var(--abad)' }} onClick={() => remove(sel)}>删除</button>
            </div>
          </div>
        ) : <div className="v2-card"><div className="v2-loading">暂无供应商，请先添加</div></div>}
      </div>
      <KbModelCard toast={toast} />
      <div className="v2-notice warn" style={{ marginTop: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span>
        <span>更换大模型供应商会<b>直接影响全平台的对话效果</b>。操作顺序：添加/编辑供应商 → 填写 API 地址与密钥 → 保存 → 设为当前使用。请勿在业务高峰期切换。</span>
      </div>
    </>
  );
}

/* ================= 基础配置 ================= */
const BASIC_KEYS = [
  ['site_name', '系统名称', '显示在浏览器标题与页面品牌处'],
  ['site_subtitle', '系统副标题', '显示在品牌名下方（如英文名 / 机构全称）'],
  ['site_footer', '页脚文案', '显示在页面底部的版权与署名文字'],
  ['contact.email', '联系邮箱', '前台页脚「联系我们」显示的邮箱（默认 dcc@wxut.edu.cn）'],
  ['llm.gateway_base_local', '模型·本地网关 base', '模型详情 curl 示例（本地部署/一体机）调用地址'],
  ['llm.gateway_base_cloud', '模型·云端网关 base', '模型详情 curl 示例（云端合作）调用地址'],
  ['kb.max_size_mb.private', '知识库·个人库上限(MB)', '个人库单库容量上限，默认 100'],
  ['kb.max_size_mb.dept', '知识库·部门库上限(MB)', '部门库单库容量上限，默认 500'],
  ['kb.max_size_mb.public', '知识库·公开库上限(MB)', '公开库单库容量上限，默认 2048（2GB）'],
  ['kb.max_size_mb', '知识库·容量兜底(MB)', '未按可见范围配置时的统一兜底，默认 500'],
  ['upload_note_placeholder', '', ''],
  ['upload_max_size', '上传大小上限', '上传文件的大小上限（MB）'],
  ['upload_allowed_types', '允许上传的文件类型', '逗号分隔的文件扩展名，如 jpg,png,pdf,docx'],
  ['labelstudio.base_url', 'AI数据工场·标注服务地址', '标注对接地址：如 http://210.28.144.245:8082'],
  ['labelstudio.token', 'AI数据工场·标注服务 Token', '标注对接令牌（请求头 Authorization: Token <token>）'],
  ['about.title', '关于页·标题', '「关于我们」页面主标题'],
  ['about.subtitle', '关于页·副标题', '「关于我们」页面副标题'],
  ['about.intro', '关于页·平台简介', '平台简介段落（长文本）'],
  ['about.arch', '关于页·技术架构', '每行一条，前台渲染为列表'],
  ['about.compliance', '关于页·数据来源与合规', '每行一条，前台渲染为列表'],
  ['about.contact', '关于页·联系我们', '联系说明文字'],
];
function BasicAdmin({ toast }) {
  const [vals, setVals] = useState(null);
  const [lsMsg, setLsMsg] = useState('');
  const testLs = () => {
    const tk = localStorage.getItem('admin_token');
    setLsMsg('检测中…');
    fetch(`${API_BASE}/dataset/labelstudio/ping`, { headers: tk ? { Authorization: 'Bearer ' + tk } : {} })
      .then((r) => r.json())
      .then((j) => { const d = j?.data || {}; setLsMsg(d.ok ? `连通 ✓（AI数据工场项目数 ${d.projects ?? '?'}）` : `失败：${d.error || j?.message || '未知'}（先保存地址与 Token）`); })
      .catch((e) => setLsMsg('请求失败：' + e.message));
  };
  const load = () => configApi.listConfigs().then((d) => {
    const map = {};
    (Array.isArray(d) ? d : d?.records || []).forEach((c) => { map[c.configKey] = c.configValue; });
    setVals(map);
  }).catch(() => { setVals({}); toast('加载失败'); });
  const [logoUp, setLogoUp] = useState(false);
  useEffect(() => { load(); }, []);
  if (!vals) return <div className="v2-loading">加载中…</div>;
  const onLogoUpload = async (e) => {
    const f = e.target && e.target.files && e.target.files[0];
    if (!f) return;
    if (!/^image\//.test(f.type || '')) { toast('请选择图片文件（PNG / JPG / SVG）'); e.target.value = ''; return; }
    setLogoUp(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const d = await fileApi.uploadFile(fd);
      const url = `${API_BASE}/files/download/${d.id}`;
      await configApi.updateConfig('site_logo', url);
      setVals({ ...vals, site_logo: url });
      toast('系统 Logo 已更新，前台刷新后生效');
    } catch (e2) { toast('上传失败：' + e2.message); }
    setLogoUp(false);
    e.target.value = '';
  };
  const resetLogo = () => configApi.updateConfig('site_logo', ' ')
    .then(() => { setVals({ ...vals, site_logo: '' }); toast('已恢复默认 Logo'); })
    .catch((e) => toast('失败：' + e.message));
  const save = async () => {
    try {
      await Promise.all(BASIC_KEYS.map(([k]) => vals[k] !== undefined && configApi.updateConfig(k, vals[k])));
      toast('基础配置已保存'); load();
    } catch (e) { toast('保存失败：' + e.message); }
  };
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">基础配置</div><div className="v2-ph-sub">系统名称、Logo、页脚与上传限制等全局参数</div></div>
      </div>
      <div className="v2-card" style={{ maxWidth: 760 }}>
        <div className="v2-kv-form">
          {BASIC_KEYS.filter(([, label]) => label).map(([k, label, hint]) => (
            <div className="v2-kv-row" key={k}>
              <span className="k">{label}</span>
              <span className="v"><input className="v2-fm-i" value={vals[k] ?? ''} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} /><div className="v2-fm-hint">{hint}</div></span>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 16 }}><button className="v2-btn" onClick={save}>保存配置</button></div>
      </div>
      <div className="v2-card" style={{ maxWidth: 760, marginTop: 14 }}>
        <div className="v2-kv-form">
          <div className="v2-kv-row">
            <span className="k">游客模式</span>
            <span className="v">
              <div className="v2-guest-switch">
                <button type="button" className={'v2-sw' + ((vals['guest.mode'] ?? 'on') !== 'off' ? ' on' : '')} aria-label="游客模式开关"
                  onClick={() => {
                    const next = (vals['guest.mode'] ?? 'on') === 'off' ? 'on' : 'off';
                    configApi.updateConfig('guest.mode', next)
                      .then(() => { setVals({ ...vals, 'guest.mode': next }); toast(next === 'off' ? '已关闭游客模式：访问任意页面均需登录' : '已开启游客模式：游客可免登录浏览'); })
                      .catch((e) => toast('保存失败：' + e.message));
                  }} />
                <span style={{ fontSize: 12.5, color: 'var(--p-t2)' }}>{(vals['guest.mode'] ?? 'on') !== 'off' ? '已开启：游客可免登录浏览广场与模型服务' : '已关闭：访问任意页面均需统一身份认证登录'}</span>
              </div>
              <div className="v2-fm-hint">开启后游客免登录浏览广场与模型服务；关闭后全站强制登录，未登录用户（含演示场景）无法进入任何页面</div>
            </span>
          </div>
        </div>
      </div>
      <div className="v2-card" style={{ maxWidth: 760, marginTop: 14 }}>
        <div className="v2-kv-form">
          <div className="v2-kv-row">
            <span className="k">建设中智能体</span>
            <span className="v">
              <div className="v2-guest-switch">
                <button type="button" className={'v2-sw' + ((vals['plaza.hide_building'] ?? 'on') !== 'off' ? ' on' : '')} aria-label="建设中智能体隐藏开关"
                  onClick={() => {
                    const next = (vals['plaza.hide_building'] ?? 'on') === 'off' ? 'on' : 'off';
                    configApi.updateConfig('plaza.hide_building', next)
                      .then(() => { setVals({ ...vals, 'plaza.hide_building': next }); toast(next === 'off' ? '已关闭隐藏：广场将展示建设中智能体（虚线卡片置底）' : '已开启隐藏：广场不展示建设中智能体'); })
                      .catch((e) => toast('保存失败：' + e.message));
                  }} />
                <span style={{ fontSize: 12.5, color: 'var(--p-t2)' }}>{(vals['plaza.hide_building'] ?? 'on') !== 'off' ? '已开启隐藏：广场不展示建设中智能体（默认）' : '已关闭隐藏：广场展示建设中智能体（虚线卡片置底）'}</span>
              </div>
              <div className="v2-fm-hint">默认隐藏：前台广场、企微广场均不展示「建设中」智能体；关闭后建设中智能体以虚线卡片展示并排在末尾。前台「智能体数量」始终只统计已上线，不含建设中与已下架</div>
            </span>
          </div>
        </div>
      </div>
      <div className="v2-card" style={{ maxWidth: 760, marginTop: 14 }}>
        <div className="v2-kv-form">
          <div className="v2-kv-row">
            <span className="k">系统 Logo</span>
            <span className="v">
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <img src={(vals['site_logo'] && String(vals['site_logo']).trim()) || './v2-logo.png?v=2'} alt="系统 Logo"
                  style={{ width: 64, height: 64, objectFit: 'contain', borderRadius: 12, border: '1px solid var(--p-line2)', background: '#FAFBFD', padding: 6 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <label className="v2-btn ghost" style={{ cursor: 'pointer', height: 34, display: 'inline-flex', alignItems: 'center', padding: '0 14px', margin: 0 }}>
                      {logoUp ? '上传中…' : '上传 Logo'}
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={onLogoUpload} />
                    </label>
                    {vals['site_logo'] && <button className="v2-btn ghost" onClick={resetLogo}>恢复默认</button>}
                  </div>
                  <div className="v2-fm-hint">建议透明背景 PNG / SVG，正方形或横向均可；用于顶栏品牌位、页脚、登录页与浏览器图标，保存后前台刷新生效</div>
                </div>
              </div>
            </span>
          </div>
        </div>
      </div>
      <div className="v2-card" style={{ maxWidth: 760, marginTop: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button className="v2-btn ghost" onClick={testLs}>测试 AI数据工场标注连通</button>
          <span style={{ fontSize: 12.5, color: 'var(--p-t3)' }}>{lsMsg || '填好上方「AI数据工场·标注服务地址 / Token」并保存后，点此自检'}</span>
        </div>
      </div>
    </>
  );
}

/* ================= 文件管理 ================= */
function FilesAdmin({ toast }) {
  const [list, setList] = useState(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const PAGE_SIZE = 20;
  const load = () => {
    import('../api/request').then(({ default: r }) => r.get('/files', { params: { page, size: PAGE_SIZE, keyword: q || undefined } }))
      .then((d) => setList(d || { records: [], total: 0 })).catch(() => { setList({ records: [], total: 0 }); toast('加载失败'); });
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [page, q]);
  const del = async (f) => {
    if (!(await confirmDialog({ title: '删除文件', text: `确认删除「${f.originalName || f.fileName || f.id}」？`, okText: '删除', danger: true }))) return;
    try { await fileApi.deleteFile(f.id); toast('已删除'); load(); } catch (e) { toast('删除失败：' + e.message); }
  };
  const download = async (f) => {
    try {
      const token = localStorage.getItem('admin_token') || localStorage.getItem('user_token') || '';
      const res = await fetch(`${API_BASE}/files/download/${f.id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) throw new Error('下载失败（' + res.status + '）');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = f.originalName || f.fileName || 'file';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { toast('下载失败：' + e.message); }
  };
  if (!list) return <div className="v2-loading">加载中…</div>;
  const recs = list.records || [];
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">文件管理</div><div className="v2-ph-sub">后台上传文件的统一管理 · 上传受基础配置的大小上限与类型白名单约束 · 共 {list.total ?? recs.length} 个</div></div>
      </div>
      <div className="v2-filter-bar">
        <input className="v2-search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="搜索文件名" style={{ width: 240 }} />
        {q && <button className="v2-link" onClick={() => { setQ(''); setPage(1); }}>清除</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--p-t4)' }}>共 {list.total ?? recs.length} 个</span>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th>文件名</th><th>大小</th><th>上传时间</th><th>操作</th></tr></thead>
          <tbody>
            {recs.map((f) => (
              <tr key={f.id}>
                <td style={{ color: 'var(--aink)' }}>{f.originalName || f.fileName || f.id}</td>
                <td className="num">{f.fileSize ? `${(f.fileSize / 1024).toFixed(0)} KB` : '—'}</td>
                <td className="num">{(f.createTime || f.createdAt || '').replace('T', ' ').slice(0, 19)}</td>
                <td>
                  <button className="v2-link" onClick={() => download(f)}>下载</button>
                  <button className="v2-link danger" onClick={() => del(f)}>删除</button>
                </td>
              </tr>
            ))}
            {!recs.length && (
              <tr><td colSpan={4} style={{ textAlign: 'center', padding: '44px 20px', color: 'var(--p-t4)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <Icon name="folder" size={40} style={{ color: '#C9D6E8' }} />
                  <div style={{ fontSize: 13.5, color: 'var(--p-t3)' }}>{q ? '没有匹配的文件' : '还没有上传过文件'}</div>
                  <div style={{ fontSize: 12 }}>智能体图标、知识库附件等素材可上传后在外链引用 · 文件同样受白名单约束</div>
                </div>
              </td></tr>
            )}
          </tbody>
        </table>
        <div className="v2-tbl-foot"><span>共 {list.total ?? recs.length} 个文件</span><Pager page={page} total={list.total ?? recs.length} size={PAGE_SIZE} onPage={setPage} /></div>
      </div>
    </>
  );
}

/* ================= 意见反馈 ================= */
const FB_TYPES = ['功能建议', '问题报告', '体验反馈', '其他'];
const FB_SOURCES = [
  { key: 'xixibuddy', label: 'XixiBuddy 客户端' },
  { key: 'web', label: '网页端' },
];
function FeedbackAdmin({ toast }) {
  const [list, setList] = useState(null);
  const [page, setPage] = useState(1);
  const [typeF, setTypeF] = useState('');
  const [srcF, setSrcF] = useState('');
  const [stF, setStF] = useState('');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState(null);
  const load = () => {
    setList(null);
    feedbackApi.listFeedback({ page, size: 20, ftype: typeF || undefined, source: srcF || undefined, status: stF === '' ? undefined : Number(stF), q: q || undefined })
      .then((d) => setList(d)).catch(() => setList({ records: [], total: 0 }));
  };
  useEffect(() => { const t = setTimeout(() => setQ(qInput), 300); return () => clearTimeout(t); }, [qInput]);
  useEffect(load, [page, typeF, srcF, stF, q]);
  const pending = (list?.records || []).filter((r) => !r.status).length;
  const mark = async (row, status) => {
    try {
      await feedbackApi.updateFeedbackStatus(row.id, status);
      toast(status ? '已标记为已处理' : '已重新打开');
      if (detail?.id === row.id) setDetail({ ...detail, status });
      load();
    } catch (e) { toast('失败：' + e.message); }
  };
  const srcLabel = (s) => (FB_SOURCES.find((x) => x.key === s) || { label: s || '未知来源' }).label;
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">意见反馈</div><div className="v2-ph-sub">各端提交的用户反馈（XixiBuddy 客户端 / 反馈页）· 按时间倒序</div></div>
      </div>
      <div className="v2-filter-bar">
        <Select value={typeF} onChange={(v) => { setPage(1); setTypeF(v); }} options={[{ value: '', label: '全部类型' }, ...FB_TYPES.map((t) => ({ value: t, label: t }))]} />
        <Select value={srcF} onChange={(v) => { setPage(1); setSrcF(v); }} options={[{ value: '', label: '全部来源' }, ...FB_SOURCES.map((s) => ({ value: s.key, label: s.label }))]} />
        <Select value={stF} onChange={(v) => { setPage(1); setStF(v); }} options={[{ value: '', label: '全部状态' }, { value: '0', label: '未处理' }, { value: '1', label: '已处理' }]} />
        <input className="v2-search" value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="搜索内容 / 联系方式" style={{ width: 210 }} />
        {(typeF || srcF || stF || q || qInput) && <button className="v2-link" onClick={() => { setTypeF(''); setSrcF(''); setStF(''); setQInput(''); setQ(''); }}>清除筛选</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--p-t4)' }}>{stF === '0' ? `本页未处理 ${pending} 条` : ''}</span>
      </div>
      {!list ? <TableSkeleton rows={8} /> : (
        <div className="v2-tbl-wrap">
          <table className="v2-table">
            <thead><tr><th>提交时间</th><th>类型</th><th>来源</th><th>反馈内容</th><th>联系方式</th><th>状态</th><th>操作</th></tr></thead>
            <tbody>
              {(list.records || []).map((r) => (
                <tr key={r.id}>
                  <td className="num" style={{ color: 'var(--p-t4)', whiteSpace: 'nowrap' }}>{(r.createdAt || r.created_at || '').toString().replace('T', ' ').slice(0, 19)}</td>
                  <td><span className={`v2-tag ${r.ftype === '问题报告' ? 'mid' : r.ftype === '功能建议' ? 'blue' : ''}`}>{r.ftype || '—'}</span></td>
                  <td style={{ color: 'var(--p-t2)', whiteSpace: 'nowrap', fontSize: 12.5 }}>{srcLabel(r.source)}</td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.content}>{r.content}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.contact || <span style={{ color: 'var(--p-t4)' }}>未留</span>}</td>
                  <td><span className={`v2-tag ${r.status ? 'ok' : 'mid'}`}>{r.status ? '已处理' : '未处理'}</span></td>
                  <td>
                    <button className="v2-link" onClick={() => setDetail(r)}>查看</button>
                    <button className="v2-link" onClick={() => mark(r, r.status ? 0 : 1)}>{r.status ? '重新打开' : '标记处理'}</button>
                  </td>
                </tr>
              ))}
              {!(list.records || []).length && (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <Icon name="send" size={36} style={{ color: '#C9D6E8' }} />
                    <div style={{ fontSize: 13 }}>暂无反馈{(typeF || srcF || stF || q) ? '，试试调整筛选条件' : '，用户提交后会出现在这里'}</div>
                  </div>
                </td></tr>
              )}
            </tbody>
          </table>
          <div className="v2-tbl-foot">
            <span>共 {list.total ?? 0} 条反馈</span>
            <Pager page={page} total={list.total ?? 0} size={20} onPage={setPage} />
          </div>
        </div>
      )}
      {detail && (
        <Modal title={`反馈详情 #${detail.id}`} onClose={() => setDetail(null)}
          footer={<>
            <button className="v2-btn ghost" onClick={() => setDetail(null)}>关闭</button>
            <button className="v2-btn" onClick={() => mark(detail, detail.status ? 0 : 1)}>{detail.status ? '重新打开' : '标记为已处理'}</button>
          </>}>
          <div className="v2-detail">
            <div className="v2-detail-row"><span className="k">提交时间</span><span className="v">{(detail.createdAt || detail.created_at || '').toString().replace('T', ' ').slice(0, 19)}</span></div>
            <div className="v2-detail-row"><span className="k">类型 / 来源</span><span className="v">{detail.ftype || '—'} · {srcLabel(detail.source)}</span></div>
            <div className="v2-detail-row"><span className="k">联系方式</span><span className="v">{detail.contact || '未留'}</span></div>
            <div className="v2-detail-row"><span className="k">反馈内容</span><span className="v"><div className="v2-detail-content">{detail.content}</div></span></div>
            {detail.version && <div className="v2-detail-row"><span className="k">客户端版本</span><span className="v">{detail.version}</span></div>}
            {(() => {
              const dev = detail.deviceInfo || detail.device_info || '';
              if (!dev) return null;
              const sep = dev.indexOf('; screen_resolution=');
              const ua = sep > -1 ? dev.slice(0, sep) : dev;
              const res = sep > -1 ? dev.slice(sep + '; screen_resolution='.length) : '';
              return (<>
                <div className="v2-detail-row"><span className="k">设备环境</span><span className="v muted">{ua}</span></div>
                {res && <div className="v2-detail-row"><span className="k">屏幕</span><span className="v muted">{res}</span></div>}
              </>);
            })()}
          </div>
        </Modal>
      )}
    </>
  );
}

/* ================= 操作日志 ================= */
function LogsAdmin() {
  const [list, setList] = useState(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const PAGE_SIZE = 20;
  useEffect(() => {
    const t = setTimeout(() => {
      logApi.listLogs({ page, size: PAGE_SIZE, keyword: q || undefined, from: from || undefined, to: to || undefined })
        .then((d) => setList(d || { records: [], total: 0 })).catch(() => setList({ records: [], total: 0 }));
    }, 250);
    return () => clearTimeout(t);
  }, [page, q, from, to]);
  if (!list) return (
    <>
      <div className="v2-page-head"><div><div className="v2-ph-title">操作日志</div><div className="v2-ph-sub">管理端关键操作记录 · 按时间倒序 · 只读</div></div></div>
      <TableSkeleton rows={8} />
    </>
  );
  const rows = list.records || [];
  return (
    <>
      <div className="v2-page-head">
        <div><div className="v2-ph-title">操作日志</div><div className="v2-ph-sub">管理端关键操作记录 · 按时间倒序 · 只读 · 共 {list.total ?? rows.length} 条</div></div>
      </div>
      <div className="v2-filter-bar">
        <input className="v2-search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="搜索操作人 / 内容 / IP" style={{ width: 230 }} />
        <input type="date" className="v2-select" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} title="起始日期" />
        <span style={{ color: 'var(--p-t4)', fontSize: 12 }}>至</span>
        <input type="date" className="v2-select" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} title="结束日期" />
        {(q || from || to) && <button className="v2-link" onClick={() => { setQ(''); setFrom(''); setTo(''); setPage(1); }}>清除筛选</button>}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--p-t4)' }}>共 {list.total ?? rows.length} 条</span>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th style={{ width: 152 }}>时间</th><th>操作人</th><th>内容</th><th style={{ width: 140 }}>IP</th><th style={{ width: 96 }}>浏览器</th></tr></thead>
          <tbody>
            {rows.map((l) => {
              const s = summarizeLog(l.operation || l.content, l.params);
              return (
                <tr key={l.id}>
                  <td className="num" style={{ color: 'var(--p-t4)', whiteSpace: 'nowrap' }}>{(l.createTime || l.createdAt || '').replace('T', ' ').slice(0, 19)}</td>
                  <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{l.operatorName || l.username || '—'}</td>
                  <td style={{ maxWidth: 420 }}>
                    <span title={s.title} style={{ display: 'inline-block', maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'bottom' }}>{s.text || '—'}</span>
                  </td>
                  <td className="num" style={{ fontFamily: 'ui-monospace,"SF Mono",Menlo,Consolas,monospace', whiteSpace: 'nowrap', fontSize: 12.5, color: 'var(--p-t3)' }}>{l.ip || '—'}</td>
                  <td title={l.os ? `${l.browser || '其他'} · ${l.os}` : undefined}>{l.browser || '—'}</td>
                </tr>
              );
            })}
            {!(list.records || []).length && <tr><td colSpan={5} style={{ textAlign: 'center', padding: 32, color: 'var(--p-t4)' }}>{(q || from || to) ? '没有匹配的日志，试试调整筛选条件' : '暂无日志'}</td></tr>}
          </tbody>
        </table>
        <div className="v2-tbl-foot">
          <span>共 {list.total ?? 0} 条记录</span>
          <Pager page={page} total={list.total ?? 0} size={20} onPage={setPage} />
        </div>
      </div>
    </>
  );
}

/* ================= 运营智能体（右下角悬浮对话，管理后台全能助手） ================= */
function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function inlineMd(s) {
  let x = escapeHtml(s);
  x = x.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  x = x.replace(/`([^`]+)`/g, '<code style="background:#F1F5F9;border-radius:4px;padding:1px 5px;font-size:12px">$1</code>');
  return x;
}
function mdBlocks(text) {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c) || c === '')) rows.push(cells);
        i++;
      }
      out.push({ type: 'table', rows });
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, '')); i++; }
      out.push({ type: 'ul', items });
      continue;
    }
    if (/^\s*\d+[.、]\s*/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+[.、]\s*/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+[.、]\s*/, '')); i++; }
      out.push({ type: 'ol', items });
      continue;
    }
    out.push({ type: 'p', text: line });
    i++;
  }
  return out;
}
function MdView({ text }) {
  const cellStyle = { border: '1px solid #E3E9F2', padding: '4px 8px', verticalAlign: 'top' };
  return (
    <>
      {mdBlocks(text).map((b, i) => {
        if (b.type === 'table') return (
          <table key={i} style={{ width: '100%', borderCollapse: 'collapse', margin: '4px 0', fontSize: 12.5 }}><tbody>
            {b.rows.map((r, ri) => (
              <tr key={ri} style={ri === 0 ? { background: '#F1F5F9', fontWeight: 600 } : undefined}>
                {r.map((c, ci) => (<td key={ci} style={cellStyle} dangerouslySetInnerHTML={{ __html: inlineMd(c) }} />))}
              </tr>
            ))}
          </tbody></table>
        );
        if (b.type === 'ul') return (
          <ul key={i} style={{ margin: '2px 0', paddingLeft: 18 }}>
            {b.items.map((it, ii) => (<li key={ii} dangerouslySetInnerHTML={{ __html: inlineMd(it) }} />))}
          </ul>
        );
        if (b.type === 'ol') return (
          <ol key={i} style={{ margin: '2px 0', paddingLeft: 18 }}>
            {b.items.map((it, ii) => (<li key={ii} dangerouslySetInnerHTML={{ __html: inlineMd(it) }} />))}
          </ol>
        );
        const heading = /^#{1,5}\s/.test(b.text);
        return <div key={i} style={heading ? { fontWeight: 600, margin: '4px 0 2px' } : undefined}
          dangerouslySetInnerHTML={{ __html: inlineMd(b.text.replace(/^#{1,5}\s/, '')) }} />;
      })}
    </>
  );
}
function OpsAgent() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState(() => [{
    role: 'assistant',
    content: '你好，我是管理后台的运营智能体。可以帮你查询和执行后台管理操作：上下架智能体、调排序、设推荐、改用户角色与权限、改配置（功能开关/每日额度）、敏感词、知识库审核、反馈处理等。删除和批量修改我会先和你确认。',
  }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  useEffect(() => { const el = boxRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs, busy, open]);
  useEffect(() => { if (open) setTimeout(() => { if (inputRef.current) inputRef.current.focus(); }, 120); }, [open]);
  const send = async (text) => {
    const content = String(text != null ? text : input).trim();
    if (!content || busy) return;
    const history = [...msgs, { role: 'user', content }];
    setMsgs(history); setInput(''); setBusy(true);
    try {
      const tk = localStorage.getItem('admin_token') || localStorage.getItem('user_token') || '';
      const r = await fetch(API_BASE + '/admin/ops/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk },
        body: JSON.stringify({ messages: history.slice(-12).map((m) => ({ role: m.role, content: m.content })) }),
      });
      const j = await r.json().catch(() => ({ code: 500, message: '响应非 JSON' }));
      if (j.code !== 200) throw new Error(j.message || ('HTTP ' + r.status));
      const d = j.data || {};
      setMsgs((p) => [...p, { role: 'assistant', content: d.reply || '（无返回）', actions: d.actions || [] }]);
    } catch (e) {
      setMsgs((p) => [...p, { role: 'assistant', content: '调用失败：' + e.message, error: true }]);
    } finally { setBusy(false); }
  };
  const chips = ['看下平台概况', '查一下今天的对话量', '列出所有智能体分类'];
  const chipStyle = { fontSize: 12, padding: '3px 10px', borderRadius: 999, border: '1px solid #E3E9F2', background: '#fff', color: '#475569', cursor: 'pointer', whiteSpace: 'nowrap' };
  return (
    <>
      {open && (
        <div style={{ position: 'fixed', right: 24, bottom: 88, width: 400, maxWidth: 'calc(100vw - 32px)', height: 560, maxHeight: 'calc(100vh - 130px)', background: '#fff', border: '1px solid #E7ECF3', borderRadius: 16, boxShadow: '0 24px 70px rgba(15,23,42,.18)', zIndex: 9999, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', background: 'linear-gradient(135deg, #1E3A8A, #4A6CF7)', color: '#fff', flexShrink: 0 }}>
            <Icon name="robot" size={18} />
            <div style={{ fontWeight: 600, fontSize: 14 }}>运营智能体</div>
            <div style={{ fontSize: 12, opacity: .8 }}>管理后台全能助手</div>
            <button onClick={() => setOpen(false)}
              style={{ marginLeft: 'auto', background: 'rgba(255,255,255,.16)', border: 'none', color: '#fff', fontSize: 12, padding: '4px 12px', borderRadius: 8, cursor: 'pointer', whiteSpace: 'nowrap' }}
              onMouseOver={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.28)'; }}
              onMouseOut={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.16)'; }}>收起</button>
          </div>
          <div ref={boxRef} style={{ flex: 1, overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, background: '#F6F8FB' }}>
            {msgs.map((m, i) => (
              <div key={i} style={m.role === 'user'
                ? { alignSelf: 'flex-end', maxWidth: '88%', background: '#4A6CF7', color: '#fff', borderRadius: 12, padding: '8px 12px', fontSize: 13.5, lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }
                : { alignSelf: 'flex-start', maxWidth: '94%', background: m.error ? '#FEF2F2' : '#fff', border: m.error ? '1px solid #FECACA' : '1px solid #EDF1F6', color: m.error ? '#B91C1C' : '#1F2937', borderRadius: 12, padding: '8px 12px', fontSize: 13.5, lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {m.role === 'user' ? m.content : <MdView text={m.content} />}
                {m.actions && m.actions.length > 0 && (
                  <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px dashed #E3E9F2', fontSize: 11.5, color: '#94A3B8' }}>
                    {m.actions.map((a, k) => (<div key={k}>· {a.tool} {a.args && Object.keys(a.args).length ? JSON.stringify(a.args).slice(0, 110) : ''}</div>))}
                  </div>
                )}
              </div>
            ))}
            {busy && (
              <div style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6, background: '#fff', border: '1px solid #EDF1F6', borderRadius: 12, padding: '8px 12px', fontSize: 12.5, color: '#94A3B8' }}>
                <Icon name="robot" size={14} /> 正在思考并执行工具…
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, padding: '8px 10px', flexWrap: 'wrap', borderTop: '1px solid #E7ECF3', flexShrink: 0 }}>
            {chips.map((c) => (
              <button key={c} style={{ ...chipStyle, opacity: busy ? .5 : 1 }} disabled={busy} onClick={() => send(c)}>{c}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, padding: '10px 12px', borderTop: '1px solid #E7ECF3', flexShrink: 0 }}>
            <input ref={inputRef} className="v2-fm-i" style={{ flex: 1, minWidth: 0, width: 'auto', height: 36, fontSize: 13 }}
              value={input} placeholder="例如：把「XX智能体」设为推荐并排到第一"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} disabled={busy} />
            <button className="v2-btn" style={{ flexShrink: 0, whiteSpace: 'nowrap', height: 36, padding: '0 16px', borderRadius: 10 }}
              onClick={() => send()} disabled={busy || !input.trim()}>发送</button>
          </div>
        </div>
      )}
      <button onClick={() => setOpen((v) => !v)} title="运营智能体"
        style={{ position: 'fixed', right: 24, bottom: 24, width: 52, height: 52, borderRadius: '50%', border: 'none', cursor: 'pointer', zIndex: 9999, background: 'linear-gradient(135deg, #1E3A8A, #4A6CF7)', color: '#fff', boxShadow: '0 10px 30px rgba(74,108,247,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {open ? <span style={{ fontSize: 24, lineHeight: 1 }}>×</span> : <Icon name="robot" size={24} />}
      </button>
    </>
  );
}
