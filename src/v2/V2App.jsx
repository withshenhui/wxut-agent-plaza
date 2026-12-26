import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';

// 与 V1 完全一致的后端接口地址（request.js 同源相对路径策略）
const API_BASE = import.meta.env.PROD ? '/agent-plaza/api/v1' : '/api/v1';
import { useNavigate, useLocation } from 'react-router-dom';
import { Icon, AgentAvatar, useToast, IconBuilding, Pager } from './ui.jsx';
import { getAgentDetail } from '../api/agent';
import { getPublicConfig } from '../api/config';
import { useV2User } from './V2User.jsx';
import { InsightHome, FundingWorkbench, NoDataScope } from './V2Insight.jsx';
import { SceneWorkbench } from './V2Scene.jsx';
import V2Teacher from './V2Teacher.jsx';
import V2Knowledge from './V2Knowledge.jsx';
import V2Capability from './V2Capability.jsx';
import V2MyAgents from './V2MyAgents.jsx';
import { EmploymentWorkbench, EmploymentIntentCard, EmploymentJobCards, StudentProfileCard } from './V2Employment.jsx';
import { IndustryNewsCards } from './V2Industry.jsx';
import { newsDateSuffix } from './newsDate.js';
import { DataWorkshop } from './V2Dataset.jsx';
import { XixiLoading } from './ui.jsx';
import { FEATURE_DEFAULTS, resolveFeatures, renderNavs, featureByKey, needOf } from './featureConfig.js';
import { isWecomEnv } from './wecomConfig.js';
import { visibleAgentsFor, canUseAgent } from './simulator.js';
import MobilePlaza from './MobilePlaza.jsx';
import MobileChatPage from './MobileChatPage.jsx';
import { useAgentChat } from './useAgentChat.js';
import { CtxTopBar, CtxNearBar, CtxBlockCard, CtxErrorCard, QuotaTopBar, QuotaErrorCard } from './ctxLimitUi.jsx';
import { marked } from 'marked';

// marked：GFM 表格 + 换行分段；raw HTML 一律转义防注入（V1 CollegeQueryPage 同款）
export function escapeHtml2(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
marked.use({
  breaks: true,
  gfm: true,
  renderer: { html(token) { return escapeHtml2(token.text); } },
});
/**
 * 收集「真实存在引用卡」的编号集合。
 * refs 可为：引用数组（[{no}]，推荐）| 数字（旧的 maxRef 口径，兼容旧调用）| falsy（无引用）。
 * 只把确实有卡的编号视为可点，避免正文 [n] 点到不存在的卡。
 */
function refSetOf(refs) {
  if (Array.isArray(refs)) {
    const s = new Set();
    refs.forEach((c) => { const n = Number(c && c.no); if (n >= 1) s.add(n); });
    return s;
  }
  if (typeof refs === 'number' && refs > 0) {
    const s = new Set();
    for (let i = 1; i <= refs; i++) s.add(i);
    return s;
  }
  return new Set();
}
export function renderMd(text, refs) {
  // 净化旧版历史数据中拼接的 HTML 尾注（改为 note 字段渲染）
  const cleaned = String(text || '').replace(/\n*<div class="v2-note-line">[\s\S]*?<\/div>\s*$/g, '').trim();
  try {
    let html = marked.parse(cleaned);
    // 正文里的引用标记 [n] → 可点击上标徽章：仅当该编号确有引用卡（no 一一对应）时渲染为可点，
    // 缺失编号（后端/模型越界产生的 [n]）保持原样纯文本，杜绝「点了没反应」。
    const refs0 = refSetOf(refs);
    if (refs0.size > 0) {
      html = html.replace(/\[(\d{1,2})\]/g, (m0, d) => {
        const no = Number(d);
        return refs0.has(no)
          ? `<sup class="v2-cref" data-ref="${no}" title="查看引用出处">[${no}]</sup>`
          : m0;
      });
    }
    return html;
  } catch { return escapeHtml2(cleaned); }
}

/** 点击正文引用标记 [n]：滚动到该条引用卡并高亮（气泡级查找——引用卡是正文容器的兄弟节点） */
export function jumpToCite(e) {
  const el = e.target.closest ? e.target.closest('.v2-cref') : null;
  if (!el) return;
  const no = Number(el.getAttribute('data-ref'));
  const bubble = e.currentTarget.closest('.v2-bubble, .wx-bubble') || e.currentTarget;
  const cite = Array.from(bubble.querySelectorAll('.v2-cite'))
    .find((x) => Number(x.getAttribute('data-no')) === no);
  if (!cite) return;
  cite.scrollIntoView({ behavior: 'smooth', block: 'center' });
  cite.classList.remove('hl');
  void cite.offsetWidth; // 重启动画
  cite.classList.add('hl');
  setTimeout(() => cite.classList.remove('hl'), 1800);
}

/** 学工号 gzip+base64 编码为 sys.user_id（与 V1 utils/agentLaunch 完全一致） */
async function encodeUserId(userId) {
  const encoded = new TextEncoder().encode(userId);
  const stream = new Blob([encoded]).stream().pipeThrough(new CompressionStream('gzip'));
  const compressed = await new Response(stream).arrayBuffer();
  const bytes = new Uint8Array(compressed);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

/** V1 同款智能体唤起：externalUrl 外跳(带登录态)/#/college-query 站内/其余进 V2 对话 */
async function launchAgentV2(navigate, agentId, user, onChat) {
  // 智能填报（39）改跳 AI教师工作台内部（不再外跳 dcs）
  if (agentId === 39) { navigate('/teacher'); return; }
  try {
    const detail = await getAgentDetail(agentId);
    const url = detail.externalUrl || detail.external_url;
    if (url) {
      if (url.startsWith('#/')) {
        // 站内路由：college-query 走 V2 流式对话，其他站内页跳 V1 对应页
        const m = url.match(/^#\/college-query\/(\d+)$/);
        if (m) { onChat(detail); return; }
        window.location.hash = url.slice(1);
        return;
      }
      const separator = url.includes('?') ? '&' : '?';
      let finalUrl = url;
      if (user?.username) {
        const encoded = await encodeUserId(user.username);
        finalUrl = `${url}${separator}sys.user_id=${encodeURIComponent(encoded)}`;
      }
      window.open(finalUrl, '_blank');
    } else {
      onChat(detail);
    }
  } catch {
    onChat(null);
  }
}

/* ============ 顶栏 ============ */
/** 兼容导出：后台「导航菜单」页（V2Admin.NavAdmin，Task 7 移除）仍从本模块 import 默认种子。
 *  改为由功能注册表 FEATURE_DEFAULTS.nav 派生，避免与注册表两处漂移；Task 6 起前台顶栏不再使用它。 */
export const NAV_DEFAULTS = FEATURE_DEFAULTS.nav.map((n) => ({ key: n.key, label: n.label }));

/** 功能注册表守卫（纯函数）：三处入口（直链 effect / guardNav / launch）统一走这里。
 *  - 功能缺失或 enabled=false → 未开放提示；
 *  - gate=login 且未登录 → 登录引导；
 *  - gate=perm 且已登录缺权限 → 权限提示。
 *  游客（无 user）始终放行浏览，仅在受控动作被触发时提示登录（保持既有行为）。 */
function gateCheck(feature, { user, perms, requireLogin, setLoginPrompt, setPermPrompt }) {
  if (!feature || feature.enabled === false) { setPermPrompt('该功能暂未开放'); return false; }
  // 角色白名单（如能力广场 roles:['admin']）：未登录或角色不在列表内一律拒绝
  const roles = Array.isArray(feature.roles) ? feature.roles.filter(Boolean) : [];
  if (roles.length && (!user || !roles.includes(user.role))) {
    setPermPrompt('该功能未对您的账号开放，如需使用请联系管理员（dcc@wxut.edu.cn）');
    return false;
  }
  const { gate, permKey } = needOf(feature);
  if (gate === 'login' && !requireLogin()) { setLoginPrompt('该功能需要登录后使用'); return false; }
  const permKeys = [permKey, ...(feature.anyPerms || [])].filter(Boolean);
  if ((gate === 'perm' || gate === 'login') && user && permKeys.length && !permKeys.some((k) => perms.includes(k))) {
    setPermPrompt('该功能未对您的账号开放，如需使用请联系管理员（dcc@wxut.edu.cn）');
    return false;
  }
  return true;
}

/** 顶栏导航：完全由功能注册表驱动（V2App 统一加载 resolved 后经 prop 传入）。
 *  加载期间（resolved===undefined）不渲染链接，避免闪现待隐藏项。 */
/** 系统信息（后台「基础配置」site_name / site_subtitle / site_logo / site_footer）——模块级缓存，全站一次加载 */
const SITE_DEFAULTS = { name: '锡职大AI中台', subtitle: 'WXUT AI Center', logo: './v2-logo.png?v=2', footer: '© 2026 Wuxi University of Technology', email: 'dcc@wxut.edu.cn', hideBuilding: true };
let siteCache = null;
export function useSiteConfig() {
  const [site, setSite] = useState(siteCache || SITE_DEFAULTS);
  useEffect(() => {
    if (siteCache) return;
    const get = (k) => getPublicConfig(k).then((d) => (d && d.configValue) || '').catch(() => '');
    Promise.all([get('site_name'), get('site_subtitle'), get('site_logo'), get('site_footer'), get('contact.email'), get('plaza.hide_building')]).then(([n, st, lg, f, em, hb]) => {
      siteCache = { name: n || SITE_DEFAULTS.name, subtitle: st || SITE_DEFAULTS.subtitle,
        logo: (lg || '').trim() || SITE_DEFAULTS.logo, footer: (f || '').trim() || SITE_DEFAULTS.footer,
        email: (em || '').trim() || SITE_DEFAULTS.email,
        // 建设中智能体隐藏开关：默认隐藏（配置缺失或非 off 一律隐藏；仅显式 off 时在广场展示）
        hideBuilding: (hb || '').trim() !== 'off' };
      setSite(siteCache);
      try {
        if (n) document.title = n;
        if ((lg || '').trim()) { // 系统 Logo 同步为浏览器 favicon
          document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((el) => el.setAttribute('href', lg));
        }
      } catch (e) { /* noop */ }
    });
  }, []);
  return site;
}

export function TopNav({ page, onNav, user, guest, onLogin, onLogout, perms, resolved }) {
  const site = useSiteConfig();
  // footOnly 外链（如 AI教学工作台）只挂页脚导航，不进顶栏
  const NAVS = resolved === undefined ? [] : renderNavs(resolved, { user, perms }).filter((n) => !n.footOnly);
  return (
    <nav className="v2-topnav">
      <a className="v2-brand" href="#/" onClick={(e) => { e.preventDefault(); onNav('plaza'); }}>
        <img src={site.logo} alt="校徽" />
        <div><div className="t1">{site.name}</div><div className="t2">{site.subtitle}</div></div>
      </a>
      <div className="v2-nav-links">
        {resolved === undefined ? null : NAVS.map((n) => n.external ? (
          <a key={n.key} className="v2-nav-link" href={n.href} target="_blank" rel="noreferrer">
            {n.label}{n.isNew && <span className="chip-new">NEW</span>}
          </a>
        ) : (
          <a key={n.key} className={`v2-nav-link${page === n.key ? ' active' : ''}`}
            href={n.key === 'plaza' ? '#/' : `#/${n.key}`}
            onClick={(e) => { e.preventDefault(); onNav(n.key); }}>
            {n.label}{n.isNew && <span className="chip-new">NEW</span>}
          </a>
        ))}
      </div>
      <div className="v2-nav-right">
        {user ? (
          <>
            <div className="v2-user" title="统一身份认证账号">
              <div className="ava">{(user.nickname || user.username || '用').slice(0, 1)}</div>
              <span className="nm">{user.nickname || user.username}</span>
              {user.collegeName && (
                <span className="v2-scope-badge" title={user.dataScope === 'all' ? '数据范围：全校' : '数据范围：本人学院'}>
                  {user.dataScope === 'all' ? '全校数据' : user.collegeName}
                </span>
              )}
            </div>
            <button className="v2-btn ghost" onClick={onLogout} title="退出登录">退出</button>
          </>
        ) : guest ? (
          <>
            <div className="v2-user" title="游客模式（免登录演示）">
              <div className="ava" style={{ background: 'linear-gradient(135deg,#94A3B8,#CBD5E1)' }}>游</div>
              <span className="nm">游客</span>
            </div>
            <button className="v2-btn ghost" onClick={onLogin} title="使用统一身份认证登录">登录</button>
          </>
        ) : (
          <button className="v2-btn ghost" onClick={onLogin}>登录</button>
        )}
      </div>
    </nav>
  );
}

/* ============ 页脚 ============ */
export function Footer({ onNav, toast, resolved, user, onDevGuide, showDev = true }) {
  // 管理后台入口随功能注册表显隐（admin.dashboard.enabled===false 时隐藏）；其余内容页入口不变
  const canAdminConsole = !user || user.role === 'admin'
    || (user.perms || []).some((p) => typeof p === 'string' && (p.startsWith('admin.') || p === 'kb.manage'));
  const showAdmin = (!resolved || resolved.byKey['admin.dashboard']?.enabled !== false) && canAdminConsole;
  const site = useSiteConfig();
  // 「平台服务」与顶栏同源：由功能注册表动态渲染（标签/顺序/显隐一致），不写死
  const footNavs = resolved === undefined ? [] : renderNavs(resolved, { user, perms: (user && user.perms) || [] });
  // 管理入口：工厂孪生/运行大屏/3D校园全景/XixiBuddy/思政大模型/教学工作台等，仅管理员可见（老板 2026-12-25 指定）
  const ADMIN_FOOT_KEYS = ['factory', 'campus3d', 'dashboard', 'xixibuddy', 'sizheng', 'teacher', 'teacherwork'];
  const footPublic = footNavs.filter((n) => !ADMIN_FOOT_KEYS.includes(n.key) && !n.adminOnly);
  const footAdmin = canAdminConsole
    ? [...footNavs.filter((n) => ADMIN_FOOT_KEYS.includes(n.key) || n.adminOnly),
       ...[{ key: 'factory', label: '智造数字孪生', href: '/v2/factory/' },
           { key: 'campus3d', label: '3D 校园全景', href: '/v2/3d/' },
           { key: 'dashboard', label: '运行大屏', href: '/ai-dashboard-prototype.html' },
           { key: 'sizheng', label: '思政大模型', href: '/v2/oneapi/' },
           { key: 'teacherwork', label: 'AI 教学工作台', href: '/v2/#/teacher' }].filter((e) => !footNavs.some((n) => n.key === e.key))]
    : [];
  const showAdminCol = canAdminConsole && footAdmin.length > 0;
  return (
    <footer className="v2-site-foot">
      <div className="v2-foot-inner">
        <div className={`v2-foot-grid${showAdminCol ? ' has-admin' : ''}`}>
          <div className="v2-foot-brand">
            <div className="row">
              <img src={site.logo} alt="校徽" />
              <div><div className="t1">{site.name}</div><div className="t2">{site.subtitle}</div></div>
            </div>
            <div className="desc">无锡职业技术大学全校统一的智能体入口与 AI 能力底座。让 AI 成为校园的新基础设施 —— 智能体对话、制度问答、数据洞察、教师工作台与桌面客户端，点开即用。</div>
          </div>
          <div className="v2-foot-col v2-foot-col-wide">
            <div className="h">平台服务</div>
            {/* 链接较多：对半拆成左右两列（左列先排满），仍由注册表驱动 */}
            <div className="v2-foot-links">
              {[footPublic.slice(0, Math.ceil(footPublic.length / 2)), footPublic.slice(Math.ceil(footPublic.length / 2))].map((half, i) => (
                <div className="v2-foot-links-col" key={i}>
                  {half.map((n) => (
                    <div className="lnk" key={n.key}
                      onClick={() => (n.external ? window.open(n.href, '_blank') : onNav(n.key))}>
                      {n.label}{n.isNew ? ' NEW' : ''}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="v2-foot-col">
            <div className="h">了解平台</div>
            <div className="lnk" onClick={() => onNav('campus')}>数智化校园建设规划</div>
            <div className="lnk" onClick={() => window.open('/v2/guide', '_blank')}>平台操作指南（完整图文版）</div>
            <div className="lnk" onClick={() => onNav('guide')}>操作指南</div>
            {user && <div className="lnk" onClick={() => { window.location.hash = '#/cap/guide'; window.scrollTo(0, 0); }}>MCP 接入指南</div>}
            <div className="lnk" onClick={() => window.open('/feedback?source=web', '_blank')}>意见反馈</div>
            <div className="lnk" onClick={() => onNav('about')}>关于我们</div>
          </div>
          <div className="v2-foot-col">
            <div className="h">开发者</div>
            {showDev && <div className="lnk" onClick={() => onNav('dev')}>智能体开发平台</div>}
            {showDev && <div className="lnk" onClick={() => (onDevGuide ? onDevGuide() : onNav('dev'))}>上架广场指引</div>}
            <div className="lnk" onClick={() => onNav('kb')}>知识库（文档问答）</div>
            {showAdmin && <div className="lnk" onClick={() => { window.location.hash = '#/admin/login'; window.scrollTo(0, 0); }}>AI中台管理后台</div>}
          </div>
          {showAdminCol && (
            <div className="v2-foot-col v2-foot-col-admin">
              <div className="h">管理入口</div>
              {footAdmin.map((n) => (
                <div className="lnk" key={'adm-' + n.key} onClick={() => window.open(n.href, '_blank')}>{n.label}</div>
              ))}
            </div>
          )}
          <div className="v2-foot-col">
            <div className="h">联系我们</div>
            <div className="lnk" style={{ cursor: 'default' }}>信息化与数据服务中心</div>
            <div className="lnk" style={{ cursor: 'default' }}>{site.email}</div>
            <div className="lnk" style={{ cursor: 'default' }}>工作日 8:30 – 17:00</div>
          </div>
        </div>
        <div className="v2-foot-copy">
          <span><b>无锡职业技术大学 · 信息化与数据服务中心</b></span>
          <span>{site.footer}</span>
        </div>
      </div>
    </footer>
  );
}

/* ============ 首页 hero ============ */
/* 首页锡锡：气泡文案轮播（打字机 + 换句）；学院数为动态，不写死 */
const heroBubbles = (collegeN) => [
  { b: '我是锡锡，你的校园 AI 助手', sub: '学习答疑 · 制度查询 · 数据洞察' },
  { b: '想查学院数据？问我呀', sub: '在校生 · 归寝 · 请假 · 消费 · 科研' },
  { b: '我接入了全校数仓', sub: (collegeN > 0 ? `${collegeN} 个学院` : '各学院') + ' + 教职工 + 领导看板' },
  { b: '制度文件也可以问我', sub: '党建 / 教学 / 科研 / 人事 8 大类' },
];

function Hero({ agents, onChat, onSearch, q, collegeTotal }) {
  // 无权限的锡锡已在上层按数据范围过滤：优先全校锡锡(111)，否则用本院锡锡；均无则隐藏入口
  const isXixi = agents.find((a) => Number(a.id) === 111) || agents.find((a) => a.categoryKey === 'college');
  const tryXixi = () => { if (isXixi) onChat(isXixi); };
  // 首页统计：智能体数与累计访问取平台全量口径（不受当前用户开放范围过滤影响）
  const [pubStats, setPubStats] = useState(null);
  useEffect(() => {
    fetch(`${API_BASE}/agents/public-stats`).then((r) => r.json())
      .then((j) => { if (j && j.data) setPubStats(j.data); }).catch(() => {});
  }, []);
  // 智能体数量只统计已上线（不含建设中/已下架）；数据来自 /agents/public-stats 的 online 口径
  const agentCount = pubStats
    ? (pubStats.online != null ? pubStats.online : pubStats.total)
    : agents.filter((a) => a.isBuilding !== 1 && a.status !== 0).length;
  const visits = pubStats ? (pubStats.visits || 0) : agents.reduce((s, a) => s + (a.visitCount || 0), 0);
  // 首页统计：知识库规模 + MCP 工具数（脱敏聚合，来自 /insight/public-overview）
  const [ov, setOv] = useState(null);
  useEffect(() => {
    const tk = localStorage.getItem('user_token') || localStorage.getItem('admin_token');
    fetch(`${API_BASE}/insight/public-overview`, { headers: tk ? { Authorization: 'Bearer ' + tk } : {} })
      .then((r) => r.json()).then((j) => setOv(j && j.data ? j.data : null)).catch(() => setOv(null));
  }, []);
  const kbLibs = ov && ov.kb && ov.kb.libs != null ? Number(ov.kb.libs) : null;
  const mcpTools = ov && ov.mcpTools != null ? Number(ov.mcpTools) : 84;
  const navigate = useNavigate();
  // P1 行业资讯：锡锡旁信息流面板（同屏4条、每3s上滚1条）；feed 失败/空/智能体停用回落欢迎气泡轮播
  const indAgent = agents.find((a) => a.agentType === 'native-industry');
  const [feed, setFeed] = useState(null);
  useEffect(() => {
    const tk = localStorage.getItem('user_token') || localStorage.getItem('admin_token');
    fetch(`${API_BASE}/industry/feed?limit=8`, { headers: tk ? { Authorization: 'Bearer ' + tk } : {} })
      .then((r) => r.json()).then((j) => { if (j && j.data && j.data.cards && j.data.cards.length) setFeed(j.data); })
      .catch(() => {});
  }, []);
  const cards = (feed && indAgent && feed.cards) || [];
  const N = cards.length;
  const HFP_ROW = 46, HFP_WIN = 4;
  const loop = N > HFP_WIN; // 条数不够一窗时静止全显，不硬轮播
  const [wStart, setWStart] = useState(0);
  const [snap, setSnap] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!loop || paused) return;
    const t = setTimeout(() => setWStart((s) => s + 1), 3000);
    return () => clearTimeout(t);
  }, [wStart, paused, loop]);
  useEffect(() => {
    // 双向滚完一轮（track 含三份卡片）后无动画归位，视觉无缝
    if (loop && (wStart >= N || wStart <= -N)) {
      const d = wStart >= N ? -N : N;
      setSnap(true); setWStart((s) => s + d);
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setSnap(false)));
      return () => cancelAnimationFrame(r);
    }
  }, [wStart, N, loop]);
  const lead = N ? ((wStart % N) + N) % N : 0;
  const collegeN = collegeTotal != null ? collegeTotal : agents.filter((a) => a.categoryKey === 'college').length;
  const bubbles = heroBubbles(collegeN);
  const [bIdx, setBIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const curB = N ? bubbles[0] : bubbles[bIdx % bubbles.length];
  useEffect(() => {
    setTyped('');
    let i = 0;
    const t = setInterval(() => { i += 1; setTyped(curB.b.slice(0, i)); if (i >= curB.b.length) clearInterval(t); }, 90);
    return () => clearInterval(t);
  }, [curB.b]);
  useEffect(() => {
    if (N || paused) return;
    const t = setTimeout(() => setBIdx((n) => (n + 1) % bubbles.length), 4500);
    return () => clearTimeout(t);
  }, [bIdx, paused, N]);
  return (
    <div className="v2-hero v2-hero-home">
      <div className="v2-hero-inner">
        <div className="v2-hero-copy">
          <div className="v2-kicker">WUXI UNIVERSITY OF TECHNOLOGY · AI CENTER</div>
          <h1>锡职大<span className="accent">AI中台</span> · 正式上线啦
            <span className="v2-confetti-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4.5 10.6 2.9 21l10.4-1.6a1.4 1.4 0 0 0 .8-2.4L6.9 9.8a1.4 1.4 0 0 0-2.4.8z"/>
                <path d="M7.4 13.7l3.4 3.4"/>
                <path d="M11.5 8.5 13 4"/>
                <path d="M14.5 11.5 19 10"/>
                <path d="M11 14 8.5 16.5"/>
                <circle cx="17" cy="5" r="1.15" fill="currentColor" stroke="none"/>
                <circle cx="21" cy="8.5" r="1" fill="currentColor" stroke="none"/>
                <circle cx="16.5" cy="15" r="1" fill="currentColor" stroke="none"/>
              </svg>
            </span>
          </h1>
          <div className="sub">让 AI 成为校园的新基础设施 —— 学习答疑、制度查询、数据洞察，一个广场全部搞定</div>
          <div className="v2-hero-search">
            <Icon name="search" size={17} style={{ color: 'var(--p-t4)', flexShrink: 0 }} />
            <input value={q} onChange={(e) => onSearch(e.target.value)} placeholder="搜索智能体名称 / 描述 / 标签…" />
            {isXixi && <button className="v2-btn" onClick={tryXixi}>和锡锡聊聊</button>}
          </div>
          <div className="v2-hero-stats">
            <div className="v2-hstat"><div className="v">{agentCount}</div><div className="k">智能体</div></div>
            <div className="v2-hstat"><div className="v">{visits.toLocaleString()}</div><div className="k">累计访问</div></div>
            <div className="v2-hstat"><div className="v">{kbLibs != null ? kbLibs.toLocaleString() : '—'}</div><div className="k">RAG 知识库</div></div>
            <div className="v2-hstat"><div className="v">{mcpTools.toLocaleString()}</div><div className="k">MCP 工具</div></div>
          </div>
        </div>
        <div className="v2-hero-side">
          <div className="v2-mascot-ring" />
          {N > 0 && (
            <div className="v2-hero-feedpanel"
              onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
              <div className="hfp-head">
                <span className="hfp-live" aria-hidden="true" />
                <span className="hfp-t">行业动态</span>
                <span className="hfp-sub">{feed.personalized ? '学院 · 最新' : '全域最新'}</span>
                <span className="hfp-cnt">{loop ? `${lead + 1} / ${N}` : `${N} 条`}</span>
                {loop && (
                  <span className="hfp-nav">
                    <button type="button" aria-label="上一页" title="上一页" onClick={() => setWStart((s) => s - 1)}>
                      <Icon name="chevD" size={12} style={{ transform: 'rotate(180deg)' }} />
                    </button>
                    <button type="button" aria-label="下一页" title="下一页" onClick={() => setWStart((s) => s + 1)}>
                      <Icon name="chevD" size={12} />
                    </button>
                  </span>
                )}
              </div>
              <div className="hfp-win" style={loop ? undefined : { height: N * HFP_ROW }}>
                <div className="hfp-track" style={{ transform: `translateY(-${loop ? (N + wStart) * HFP_ROW : 0}px)`, transition: snap ? 'none' : undefined }}>
                  {(loop ? cards.concat(cards, cards) : cards).map((c, i) => (
                    <a className="hfp-row" key={i} title={c.title}
                      href={c.url} target="_blank" rel="noreferrer">
                      <div className="hfp-l1">
                        <span className="hfp-tag">{c.domainName || c.domain}</span>
                        <span className="hfp-title">{c.title}</span>
                      </div>
                      <div className="hfp-m">{c.sourceName || '公开行业渠道'}{newsDateSuffix(c)}</div>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}
          <div className="v2-mascot-bubble above" style={{ right: 0, top: 6 }}
            onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
            <b>{typed}{typed.length < curB.b.length ? <span className="cursor" /> : ''}</b>
            <div className="sub">{curB.sub}</div>
            {!N && bubbles.length > 1 && (
              <div className="hf-dots">{bubbles.map((_, i) => (
                <span key={i} className={i === bIdx % bubbles.length ? 'on' : ''} onClick={() => setBIdx(i)} />
              ))}</div>
            )}
            <span className="tail" />
          </div>
          <div className="v2-hero-mascot">
            <img src="./v2-xixi.png" alt="锡锡 · 无锡职业技术大学 AI 形象" />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============ 广场 ============ */
function Plaza({ agents, cats, q, setQ, onChat, onNav, toast, cat = '全部', onCat, showTeacher = false, collegeTotal }) {
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  // 广场只展示"可用/建设中"的智能体：过滤掉已下架（status=0），避免下架项混入列表与计数
  const vis = agents.filter((a) => a.status !== 0);
  // 分类/全部计数只统计已上线（不含建设中），与首页「智能体」数量同口径
  const onlineVis = vis.filter((a) => a.isBuilding !== 1);
  const labels = ['全部', ...cats.map((c) => c.label)];
  const cnt = (l) => (l === '全部' ? onlineVis.length : onlineVis.filter((a) => a.categoryName === l).length);
  const rows = vis.filter((a) =>
    (cat === '全部' || a.categoryName === cat) &&
    (!q || (a.name + a.description + a.categoryName + (a.tags || []).join('')).includes(q)));
  // 「全部」tab：推荐置顶 + 使用次数降序；建设中排最后（其余 tab 保持原顺序）
  const sorted = cat === '全部' && !q
    ? [...rows].sort((a, b) => {
        const ba = a.isBuilding === 1 ? 1 : 0, bb = b.isBuilding === 1 ? 1 : 0;
        if (ba !== bb) return ba - bb;
        const ra = a.isRecommended === 1 ? 0 : 1, rb = b.isRecommended === 1 ? 0 : 1;
        if (ra !== rb) return ra - rb;
        return (b.visitCount || 0) - (a.visitCount || 0);
      })
    : rows;
  return (
    <>
      <Hero agents={agents} onChat={onChat} onSearch={setQ} q={q} collegeTotal={collegeTotal} />
      {showTop && (
        <button className="v2-to-top" title="回到顶部" aria-label="回到顶部" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5" /><path d="M5 12l7-7 7 7" /></svg>
        </button>
      )}
      <div className="v2-body">
        {showTeacher && (
          <div className="v2-dev-banner">
            <div className="ic"><Icon name="clipboard" size={22} /></div>
            <div className="bd">
              <div className="t">AI 教师工作台 <span className="tg">教师</span></div>
              <div className="d">智能填报、行业动态与教师常用工具一站直达 —— 常用表单在线填写，行业资讯与实践案例随时查阅，让日常教学事务更省心。</div>
            </div>
            <button className="v2-btn" style={{ height: 38, padding: '0 20px', flexShrink: 0 }} onClick={() => onNav('teacher')}>进入工作台 →</button>
          </div>
        )}
        <div className="v2-cat-chips">
          {labels.map((l) => (
            <span key={l} className={`v2-chip${cat === l ? ' on' : ''}`} onClick={() => onCat && onCat(l)}>
              {l}<span className="n">{cnt(l)}</span>
            </span>
          ))}
        </div>
        <div className="v2-agent-grid">
          {rows.length ? sorted.map((a) => {
            const building = a.isBuilding === 1;
            return (
            <div key={a.id} className={`v2-ag-card${building ? ' building' : ''}`} onClick={() => building ? toast('该智能体建设中，敬请期待') : onChat(a)}>
              {building ? <span className="rec bld">建设中</span> : (a.isRecommended === 1 && <span className="rec">推荐</span>)}
              <div className="em">{building ? <IconBuilding size={34} /> : <AgentAvatar agent={a} size={36} />}</div>
              <div className="nm">{a.name}</div>
              <div className="ds">{a.description || ''}</div>
              <div className="tags">{(a.tags || []).map((t, i) => <span key={i} className="tg">{t}</span>)}</div>
              <div className="ft">
                <span className="cat">{a.categoryName}</span>
                <span className="cnt">{building ? '开发建设中' : `访问 ${(a.visitCount || 0).toLocaleString()} 次`}</span>
              </div>
            </div>
            );
          }) : <div className="v2-empty">没有找到匹配的智能体，换个关键词试试</div>}
        </div>
      </div>
    </>
  );
}

/* ============ 对话页（SSE 流式，V1 同协议） ============ */
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function mdLite(t) {
  let s = escapeHtml(t);
  const lines = s.split('\n'); let out = ''; let tbl = [];
  const flush = () => {
    if (tbl.length) {
      const rows = tbl.filter((r) => !/^[\s|:-]+$/.test(r));
      if (rows.length) {
        const cells = (r) => r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
        out += '<table>' + rows.map((r, i) => '<tr>' + cells(r).map((c) => `<t${i === 0 ? 'h' : 'd'}>${c}</t${i === 0 ? 'h' : 'd'}>`).join('') + '</tr>').join('') + '</table>';
      }
      tbl = [];
    }
  };
  for (const ln of lines) {
    if (/^\s*\|/.test(ln)) { tbl.push(ln); continue; }
    flush();
    out += (out ? '<br>' : '') + ln;
  }
  flush();
  return out.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
}

function ChatPage({ agent, onExit, onNeedLogin, user }) {
  const navigate = useNavigate();
  const scrollRef = useRef(null);
  // 对话内核（会话/历史/保存/欢迎语/三协议 SSE/删除/placeholder）与移动全页共用同一 hook
  const {
    convs, activeId, setActiveId, msgs, input, setInput, send, newChat, delConv, setMsgFeedback,
    loading, toolStatus, suggestions, phPool, phIdx, isRag, isEmp, isIndustry, gw, empProfile, currentModel, bottomRef,
    ctxLevel, ctxPct, ctxBlocked, quota,
  } = useAgentChat(agent, { user, onNeedLogin });
  // 回答质量反馈（有用/没用）：匿名不可评，仅登录用户可提交一次
  const rateMessage = async (m, fb) => {
    if (!m.logId || m.feedback === fb) return;
    const tk = localStorage.getItem('user_token');
    if (!tk) { onNeedLogin?.('登录后可以对回答进行质量评价'); return; }
    const prev = m.feedback;
    setMsgFeedback(m.id, fb);
    try {
      const r = await fetch(`${API_BASE}/agent-quality/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` },
        body: JSON.stringify({ logId: m.logId, feedback: fb }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || (j && j.code !== undefined && j.code !== 200 && j.code !== 0)) throw new Error(j.message || '反馈失败');
    } catch (e) {
      setMsgFeedback(m.id, prev);
    }
  };

  // P1 行业指令：#/chat/{id}?news={newsId} 进入即自动发问解读该条资讯（信息流点击跳转协议）
  // #/chat/{id}?q={问题} 进入即自动发问（教师工作台「总结本周行业要点」等快捷动作）
  const location = useLocation();
  const askedNewsRef = useRef(null);
  const askedQRef = useRef(null);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const nid = params.get('news');
    const q = params.get('q');
    if (!agent || agent.agentType !== 'native-industry') return;
    if (nid) {
      if (askedNewsRef.current === nid) return;
      if (!localStorage.getItem('user_token')) return;
      askedNewsRef.current = nid;
      const tk = localStorage.getItem('user_token');
      fetch(`${API_BASE}/industry/news/${nid}`, { headers: tk ? { Authorization: `Bearer ${tk}` } : {} })
        .then((r) => r.json()).then((j) => {
          const t = j && j.data && j.data.title;
          if (t) send(`帮我解读这条资讯：${t}`);
          navigate(`/chat/${agent.id}`, { replace: true });
        }).catch(() => {});
      return;
    }
    if (q) {
      if (askedQRef.current === q) return;
      if (!localStorage.getItem('user_token')) return;
      askedQRef.current = q;
      send(q);
      navigate(`/chat/${agent.id}`, { replace: true });
    }
  }, [location.search, agent]);

  return (
    <div className="v2-chat-shell v2-chat-wide">
      {/* 左：返回广场（独立于历史栏）+ 历史会话 */}
      <div className="v2-chat-left">
        <button className="v2-back-plaza" onClick={() => navigate('/')}>
          <Icon name="back" size={14} /> 返回广场
        </button>
        <aside className="v2-chat-history">
        <button className="v2-btn" style={{ width: '100%', marginBottom: 12 }} onClick={newChat}>＋ 新对话</button>
        <div className="v2-conv-list">
          {convs.map((c) => (
            <div key={c.id} className={`v2-conv-item${c.id === activeId ? ' on' : ''}`} onClick={() => setActiveId(c.id)}>
              <span className="t">{c.title}</span>
              <button className="rm" onClick={(e) => delConv(e, c.id)} title="删除">✕</button>
            </div>
          ))}
          {!convs.length && <div style={{ fontSize: 11.5, color: 'var(--p-t4)', textAlign: 'center', padding: '12px 0' }}>暂无历史对话</div>}
        </div>
        </aside>
      </div>

      {/* 中：对话 */}
      <div className="v2-chat-col">
        <div className="v2-chat-head">
          <div className="em"><AgentAvatar agent={agent} size={30} /></div>
          <div>
            <div className="t">{agent.name}</div>
            <div className="d">{agent.description || ''}</div>
          </div>
          <div style={{ flex: 1 }} />
          <span className="v2-model-chip">{isEmp ? '校园就业 · 智能匹配' : isRag ? '知识库 RAG 问答' : (gw ? `MCP：${gw}` : '平台默认模型')}</span>
        </div>
        {/* 对话内容较多（≥70% 可用长度）：顶部浅色细条提示，可继续也可新建对话 */}
        {ctxLevel === 'warn' && <CtxTopBar pct={ctxPct} />}
        {/* 每日 token 额度徽章（登录用户；enabled=false 只显示用量） */}
        {quota && <QuotaTopBar quota={quota} />}
        <div className="v2-chat-scroll" ref={scrollRef}>
          {isEmp && empProfile && <StudentProfileCard profile={empProfile} />}
          {msgs.map((m) => (
            <div key={m.id} className={`v2-msg ${m.sender === 'user' ? 'user' : 'ai'}`}>
              {m.sender === 'user'
                ? <div className="who">我</div>
                : <div className="who"><AgentAvatar agent={agent} size={26} /></div>}
              <div className="v2-bubble v2-md">
                {m.sender === 'user'
                  ? <div dangerouslySetInnerHTML={{ __html: escapeHtml2(m.content).replace(/\n/g, '<br>') }} />
                  : m.content
                    ? <div dangerouslySetInnerHTML={{ __html: renderMd(m.content, m.citations) }} onClick={jumpToCite} />
                    : ((m.ctxError || m.quotaError) ? null : <div className="v2-loading-inline"><span className="v2-typing"><i></i><i></i><i></i></span>{toolStatus || '正在思考…'}</div>)}
                {/* 兜底：服务端判定"本次内容过长"→ 气泡内友好提示卡（不显示任何技术字眼） */}
                {m.sender === 'agent' && m.ctxError && <CtxErrorCard onNewChat={newChat} />}
                {m.sender === 'agent' && m.quotaError && <QuotaErrorCard />}
                {m.sender === 'agent' && !m.streaming && m.citations && m.citations.length > 0 && (
                  <div className="v2-cites">
                    <div className="v2-cites-t">原文引用（{m.citations.length}）</div>
                    {m.citations.map((c) => (
                      <div key={c.no} data-no={c.no} className="v2-cite" title={c.q || c.txt || c.a || '点击查看原文'}>
                        <span className="no">[{c.no}]</span>
                        <span className={`tag ${c.type === 'qa' ? 'blue' : 'grey'}`}>{c.type === 'qa' ? '问答' : '原文'}</span>
                        <span className="src">{c.doc}{c.loc ? ` · ${c.loc}` : ''}</span>
                      </div>
                    ))}
                  </div>
                )}
                {m.sender === 'agent' && !m.streaming && m.guide && (
                  <EmploymentIntentCard guide={m.guide} onSubmit={async (picked, summary) => {
                    const tk = localStorage.getItem('user_token');
                    try {
                      await fetch(`${API_BASE}/employment/intent`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...(tk ? { Authorization: `Bearer ${tk}` } : {}) },
                        body: JSON.stringify(picked),
                      });
                    } catch (e) { /* 意向保存失败不阻塞推荐 */ }
                    send(summary || '帮我推荐适合我的岗位');
                  }} />
                )}
                {/* 岗位卡等"思考"结束（正文开始/回复完成）后再出现，避免与思考提示同时在场 */}
                {m.sender === 'agent' && m.jobs && m.jobs.length > 0 && (m.content || !m.streaming) && <EmploymentJobCards jobs={m.jobs} onAsk={(q) => send(q)} />}
                {m.sender === 'agent' && m.news && m.news.length > 0 && (m.content || !m.streaming) && <IndustryNewsCards news={m.news} />}
                {m.sender === 'agent' && !m.streaming && m.note && <div className="v2-note-line">{m.note}</div>}
                {m.sender === 'agent' && !m.streaming && m.logId && (
                  <div className="v2-fb">
                    {m.feedback
                      ? <span className="v2-fb-done">{m.feedback > 0 ? '感谢反馈：这个回答有帮助' : '已记录：这个回答没有帮助，我们会持续改进'}</span>
                      : <>
                          <span className="v2-fb-q">这个回答有帮助吗？</span>
                          <button type="button" className="v2-fb-btn" onClick={() => rateMessage(m, 1)}>有帮助</button>
                          <button type="button" className="v2-fb-btn" onClick={() => rateMessage(m, -1)}>没帮助</button>
                        </>}
                  </div>
                )}
              </div>
            </div>
          ))}

          <div ref={bottomRef} />
        </div>
        <div className="v2-chat-inputbar">
          {/* 快接近上限（≥85%）：输入区上方黄条 + 新建对话 */}
          {ctxLevel === 'near' && <CtxNearBar onNewChat={newChat} />}
          <div className="v2-suggests">
            {suggestions.map((q, i) => <span key={i} className="v2-sug" onClick={() => send(q)}>{q}</span>)}
          </div>
          <div className="v2-input-box">
            <textarea
              rows={1}
              value={input}
              placeholder={`试试问：${phPool[phIdx % phPool.length]}` || '输入你的问题…'}
              onChange={(e) => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 110) + 'px'; }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            />
            <button className="v2-send" onClick={() => send()} disabled={loading} title="发送"><Icon name="send" size={17} /></button>
          </div>
          {/* 发送前预检被拦下：输入区下方提示卡（内容不丢） */}
          {ctxBlocked && <CtxBlockCard onNewChat={newChat} />}
          <div className="v2-input-hint">Enter 发送 · Shift + Enter 换行 · 内容由 AI 生成，请注意核对</div>
        </div>
      </div>

      {/* 右：智能体信息（按智能体能力定制：RAG 制度类 / MCP 数据类） */}
      <aside className="v2-chat-side">
        <div className="v2-side-card">
          <div className="t">智能体信息</div>
          <div className="em"><AgentAvatar agent={agent} size={48} /></div>
          <div className="nm">{agent.name}</div>
          <div style={{ textAlign: 'center', marginTop: 8 }}>
            <span className="v2-tag blue">{agent.categoryName}</span>
          </div>
          <div style={{ marginTop: 14 }}>
            <div className="v2-kvv"><span className="k">使用模型</span><span className="v" style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 11.5 }}>{currentModel || (gw ? '平台默认' : '—')}</span></div>
            {isEmp
              ? <div className="v2-kvv"><span className="k">匹配引擎</span><span className="v">学籍画像 + 岗位库</span></div>
              : isRag
              ? <div className="v2-kvv"><span className="k">知识引擎</span><span className="v">RAG 检索 + 原文引用</span></div>
              : isIndustry
              ? <div className="v2-kvv"><span className="k">资讯引擎</span><span className="v">公开行业渠道 + 要点综述</span></div>
              : <div className="v2-kvv"><span className="k">MCP 服务</span><span className="v" style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 11.5 }}>{gw || '—'}</span></div>}
            <div className="v2-kvv"><span className="k">累计访问</span><span className="v">{(agent.visitCount || 0).toLocaleString()} 次</span></div>
            {isEmp
              ? <div className="v2-kvv"><span className="k">岗位库更新</span><span className="v">主流招聘网站 · 每日自动同步</span></div>
              : isRag
              ? <div className="v2-kvv"><span className="k">知识库更新</span><span className="v">部门维护 · 即时生效</span></div>
              : isIndustry
              ? <div className="v2-kvv"><span className="k">资讯更新</span><span className="v">采集器每 30 分钟一轮</span></div>
              : <div className="v2-kvv"><span className="k">数据更新</span><span className="v">每日自动同步</span></div>}
          </div>
        </div>
        <div className="v2-side-card">
          <div className="t">使用提示</div>
          <div style={{ fontSize: 11.5, color: 'var(--p-t3)', lineHeight: 1.75, marginTop: 8 }}>
            {isEmp
              ? <>① 直接说「帮我推荐岗位」「我想找无锡的实习」，我会读取你的学籍信息（专业/年级）并匹配校招岗位。<br />
                 ② 每条推荐附匹配分、推荐理由与可补短板；岗位信息来自公开校招渠道，仅供参考。<br />
                 ③ 完善「就业意向」（城市/岗位类型/薪资）后推荐会更准。</>
              : isRag
              ? <>① 直接用自然语言提问，如「{phPool[phIdx % phPool.length] || '教师请假流程是什么'}」。<br />
                 ② 回答附「原文引用」，点击编号可查看出处文档与条款，重要事项请以原文为准。<br />
                 ③ 库内没有的问题会如实说明，建议咨询对应主管部门。</>
              : isIndustry
              ? <>① 直接说「智能制造最近有什么动态」「集成电路本周要闻」，按学校专业集群聚合行业公开资讯。<br />
                 ② 每条资讯附要点综述与原文链接，引用编号可对照卡片；资讯仅供参考，以原文为准。<br />
                 ③ 采集器每 30 分钟更新一轮，暂无入库时会如实说明，可换时间窗或行业域再问。</>
              : <>① 直接用自然语言提问，如「查一下机械学院昨天的晚归人数」。<br />
                 ② 涉及个人信息的查询仅限授权岗位，结果请勿外传。<br />
                 ③ 数据来自学校数仓，考勤类数据约有 1–2 天同步延迟。</>}
          </div>
        </div>
      </aside>
    </div>
  );
}

/* ============ 模型服务 ============ */
/* 模型调用示例的网关 base：后台「基础配置」可改（llm.gateway_base_local / llm.gateway_base_cloud） */
const LLM_GW_DEF = { local: 'https://aiask.wxut.edu.cn/llm/v1/chat/completions', cloud: 'https://zhenze-huhehaote.cmecloud.cn/v1/chat/completions' };
/* 模型显示名称（广场/详情标题）保持 name；直连上游调用时的实际模型名单独映射（如 OneAPI 映射 Qwen4-Max → qwen/qwen4-max） */
const MODEL_API_ALIAS = { 'Qwen4-Max': 'qwen/qwen4-max', 'Qwen3.8-Max': 'qwen/qwen3.8-max' };
let LLM_GW = { ...LLM_GW_DEF };
function apiModelOf(m) {
  return (m && (m.apiModel || MODEL_API_ALIAS[m.name])) || (m && m.name) || '';
}
function curlOf(m) {
  const isLocal = (m.provider || '').includes('一体机');
  const base = isLocal ? LLM_GW.local : LLM_GW.cloud;
  return `curl --location "${base}" \
  --header "Content-Type: application/json" \
  --header "Authorization: Bearer api_key" \
  --data '{
  "model": "${apiModelOf(m)}",
  "messages": [
    {"role": "system", "content": "You are a helpful assistant."},
    {"role": "user", "content": "3.11和3.9谁大"}
  ],
  "stream": true
}'`;
}
function respOf(m) {
  return `{
  "id": "chatd8a3878-…", "object": "chat.completion", "created": 1764894852,
  "model": "${apiModelOf(m)}",
  "choices": [
    { "index": 0, "finish_reason": "stop",
      "message": { "role": "assistant", "content": "比较十分位：1 < 9，所以 3.11 < 3.9，3.9 更大。" } }
  ],
  "usage": { "prompt_tokens": 15, "completion_tokens": 120, "total_tokens": 135 }
}`;
}

/* 价格雷达：单文件页 /v2/radar.html 原样托管，平台内 iframe 嵌入（#/models/radar） */
function ModelRadar({ onBack }) {
  return (
    <div className="v2-radar-wrap">
      <div className="v2-radar-bar">
        <button className="v2-link" onClick={onBack}>← 返回模型服务</button>
        <span className="t">大模型价格雷达 · 国内主流模型价格与选型</span>
        <a className="v2-link" style={{ textDecoration: 'none' }} href="radar.html" target="_blank" rel="noopener">新窗口打开</a>
      </div>
      <iframe title="大模型价格雷达" src="radar.html" className="v2-radar-frame" />
    </div>
  );
}

function Models({ toast, onRadar }) {
  const [tab, setTab] = useState('general');
  const [q, setQ] = useState('');
  const [mg, setMg] = useState(null);
  const [mv, setMv] = useState(null);
  const [sel, setSel] = useState(null);
  const [selBox, setSelBox] = useState(null); // 详情弹窗居中范围：右侧内容列的视口x区间（不含左侧筛选）
  const mainRef = useRef(null);
  const openSel = (m) => {
    setSel(m);
    const r = mainRef.current && mainRef.current.getBoundingClientRect();
    // 垂直居中区域排除顶栏：取 v2-topnav 实际高度
    const nav = document.querySelector('.v2-topnav');
    const navH = nav ? Math.round(nav.getBoundingClientRect().height) : 60;
    setSelBox(r ? { left: r.left, width: r.width, navH } : null);
  };
  const [copied, setCopied] = useState('');
  // 网关 base 从后台配置读取（缺省用内置），供 curl 示例使用
  const [, setGwTick] = useState(0);
  useEffect(() => {
    let alive = true;
    Promise.all([getPublicConfig('llm.gateway_base_local'), getPublicConfig('llm.gateway_base_cloud')])
      .then(([a, b]) => {
        if (!alive) return;
        LLM_GW = {
          local: ((a && a.configValue) || '').trim() || LLM_GW_DEF.local,
          cloud: ((b && b.configValue) || '').trim() || LLM_GW_DEF.cloud,
        };
        setGwTick((n) => n + 1);
      }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const [fProv, setFProv] = useState({});   // 左侧筛选：供应商
  const [fType, setFType] = useState({});   // 左侧筛选：模型类型
  const [page, setPage] = useState(1);
  const doCopy = (txt, key) => {
    navigator.clipboard?.writeText(txt).then(() => { setCopied(key); toast('已复制到剪贴板'); setTimeout(() => setCopied(''), 1800); }).catch(() => toast('复制失败，请手动选择复制'));
  };
  useEffect(() => {
    fetch(`${API_BASE}/models?category=general&size=200`).then((r) => r.json())
      .then((j) => setMg(j.data?.records || [])).catch(() => setMg([]));
    fetch(`${API_BASE}/models?category=vertical&size=200`).then((r) => r.json())
      .then((j) => setMv(j.data?.records || [])).catch(() => setMv([]));
  }, []);
  // 弹窗打开时锁定背景滚动（模态框惯例，与 ui.jsx 的 Modal 行为一致）
  useEffect(() => {
    if (!sel) return;
    document.body.classList.add('v2-modal-open');
    return () => document.body.classList.remove('v2-modal-open');
  }, [sel]);
  // 筛选/搜索/切 tab 时回到第一页
  useEffect(() => { setPage(1); }, [tab, q, fProv, fType]);
  if (!mg || !mv) return <div className="v2-body"><XixiLoading text="AI加载数据中…" /></div>;
  const all = tab === 'general' ? mg : mv;
  // 左侧筛选统计（按当前 tab 数据）
  const provs = Array.from(all.reduce((mp, m) => mp.set(m.provider || '—', (mp.get(m.provider || '—') || 0) + 1), new Map()).entries()).sort((a, b) => b[1] - a[1]);
  const types = Array.from(all.reduce((mp, m) => mp.set(m.type || '—', (mp.get(m.type || '—') || 0) + 1), new Map()).entries()).sort((a, b) => b[1] - a[1]);
  const provSel = Object.keys(fProv).filter((k) => fProv[k]);
  const typeSel = Object.keys(fType).filter((k) => fType[k]);
  const filtered = all.filter((m) =>
    (!q || [m.name, m.provider, m.type, m.description, ...(m.tags || [])].join(' ').toLowerCase().includes(q.toLowerCase())) &&
    (provSel.length === 0 || provSel.includes(m.provider || '—')) &&
    (typeSel.length === 0 || typeSel.includes(m.type || '—')));
  const PAGE_SIZE = 12;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, totalPages);
  const list = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);
  const toggleF = (setter) => (key) => setter((prev) => ({ ...prev, [key]: !prev[key] }));
  const filterActive = provSel.length > 0 || typeSel.length > 0 || !!q;
  const provLogo = (m) => {
    if (m.iconUrl) return m.iconUrl; // 后台配置的图标优先
    const n = ((m.name || '') + (m.provider || '')).toLowerCase();
    if (n.includes('qwen')) return './v2-qwen.svg';
    if (n.includes('baai') || n.includes('bge')) return './v2-zhiyuan.svg';
    if (n.includes('deep')) return './v2-deepseek.svg';
    if ((m.provider || '').includes('无锡职大')) return './v2-xixi.png';
    return null;
  };
  // 背景 logo 墙：供应商 logo 淡色错落排布
  const bgLogos = [
    { src: './v2-deepseek.svg', x: 3, y: 6, s: 150, r: -14 },
    { src: './v2-qwen.svg', x: 14, y: 38, s: 110, r: 10 },
    { src: './v2-zhiyuan.svg', x: 7, y: 66, s: 130, r: -8 },
    { src: './v2-qwen.svg', x: 24, y: 12, s: 90, r: 16 },
    { src: './v2-deepseek.svg', x: 84, y: 10, s: 120, r: 12 },
    { src: './v2-zhiyuan.svg', x: 90, y: 44, s: 150, r: -12 },
    { src: './v2-qwen.svg', x: 82, y: 74, s: 100, r: -16 },
    { src: './v2-xixi.png', x: 40, y: 82, s: 90, r: 8 },
    { src: './v2-deepseek.svg', x: 60, y: 4, s: 80, r: 18 },
    { src: './v2-zhiyuan.svg', x: 55, y: 88, s: 110, r: 10 },
    { src: './v2-qwen.svg', x: 72, y: 30, s: 70, r: -20 },
    { src: './v2-deepseek.svg', x: 18, y: 88, s: 95, r: 6 },
  ];
  return (
    <>
      <div className="v2-models-bg" aria-hidden="true">
        {bgLogos.map((l, i) => (
          <img key={i} src={l.src} alt="" style={{ left: `${l.x}%`, top: `${l.y}%`, width: l.s, transform: `rotate(${l.r}deg)` }} />
        ))}
      </div>
      <div className="v2-sec-head v2-models-head">
        <h2>模型服务</h2>
        <p>学校本地部署与外部合作的大模型能力统一纳管 · 智能体经平台统一调用</p>
      </div>
      <div className="v2-body" style={{ maxWidth: 1240, paddingBottom: 0 }}>
        <div className="v2-radar-entry">
          <span className="ic"><Icon name="chart" size={18} /></span>
          <div className="tx">
            <b>大模型价格雷达</b>
            <span>国内主流模型输入 / 输出 / 缓存价格比对 · 按任务选型 · 价格趋势</span>
          </div>
          <button className="v2-btn" style={{ height: 30, padding: '0 16px', fontSize: 12.5, flexShrink: 0 }} onClick={onRadar}>进入价格雷达</button>
        </div>
      </div>
      <div className="v2-body" style={{ maxWidth: 1240 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <div className="v2-tabs">
            <div className={`v2-tab${tab === 'general' ? ' on' : ''}`} onClick={() => setTab('general')}>通用<span className="n">{mg.length}</span></div>
            <div className={`v2-tab${tab === 'vertical' ? ' on' : ''}`} onClick={() => setTab('vertical')}>垂类<span className="n">{mv.length}</span></div>
          </div>
          <div className="v2-m-search">
            <Icon name="search" size={15} style={{ color: 'var(--p-t4)', flexShrink: 0 }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索模型名称 / 供应商 / 类型 / 标签…" />
            <span className="cnt">{filterActive ? `${filtered.length} / ${all.length}` : `共 ${all.length} 个`}</span>
          </div>
        </div>
        <div className="v2-mdl-layout">
          <aside className="v2-mdl-filter">
            <div className="fh"><span>筛选</span>{(provSel.length || typeSel.length) ? <span className="rst" onClick={() => { setFProv({}); setFType({}); }}>重置</span> : null}</div>
            <div className="fgrp">
              <div className="ft">模型供应商</div>
              {provs.map(([p, n]) => (
                <label key={p} className={`fopt${fProv[p] ? ' on' : ''}`} onClick={() => toggleF(setFProv)(p)}>
                  <i className="cbx" /><span className="lb">{p}</span><em>{n}</em>
                </label>
              ))}
            </div>
            <div className="fgrp">
              <div className="ft">模型类型</div>
              {types.map(([t, n]) => (
                <label key={t} className={`fopt${fType[t] ? ' on' : ''}`} onClick={() => toggleF(setFType)(t)}>
                  <i className="cbx" /><span className="lb">{t}</span><em>{n}</em>
                </label>
              ))}
            </div>
          </aside>
          <div className="v2-mdl-main" ref={mainRef}>
        <div className="v2-model-grid" style={{ marginTop: 0 }}>
          {list.length ? list.map((m) => {
            const logo = provLogo(m);
            const bld = (m.tags || []).includes('建设中');
            return (
              <div key={m.id} className={`v2-mdl-card${bld ? ' building' : ''}`} style={{ cursor: 'pointer' }} onClick={() => (m.tryoutUrl ? window.open(m.tryoutUrl, '_blank', 'noopener') : openSel(m))} title={m.tryoutUrl ? '点击前往在线体验' : '点击查看 API 调用说明'}>
                <div className="v2-mdl-top">
                  <span className="pv">{logo
                    ? <img src={logo} alt={m.provider || ''} onError={(e) => { e.target.style.display = 'none'; }} />
                    : <Icon name="chip" size={19} />}</span>
                  <span className="nm">{m.name}</span>
                </div>
                <div className="ds">{m.description || ''}</div>
                <div style={{ marginTop: 13, paddingTop: 12, borderTop: '1px solid #F3F6FA' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>{(m.tags || []).filter((t) => t !== '校园免费').map((t, i) => <span key={i} className={`v2-tag ${t === '接入中' ? 'mid' : t === '建设中' ? 'off' : 'blue'}`}>{t}</span>)}</span>
                    {bld
                      ? <span className="v2-dot-off"><i />建设中</span>
                      : <span className="v2-dot-on"><i />{(m.tags || []).includes('接入中') ? '接入中' : '服务中'}</span>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--p-t4)', marginTop: 7, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.provider || '—'} · {m.type || ''}</div>
                </div>
              </div>
            );
          }) : <div className="v2-empty">没有找到匹配的模型，换个关键词或筛选条件试试</div>}
        </div>
        {filtered.length > PAGE_SIZE && (
          <div className="v2-mdl-pager">
            <span className="tot">共 {filtered.length} 个模型 · 第 {curPage}/{totalPages} 页</span>
            <Pager page={curPage} total={filtered.length} size={PAGE_SIZE} onPage={setPage} />
          </div>
        )}
          </div>
        </div>
        {sel && selBox && (
          <>
            <div className="v2-modal-mask" style={{ background: 'rgba(15,23,42,.16)' }} onClick={(e) => { if (e.target === e.currentTarget) setSel(null); }} />
            <div style={{ position: 'fixed', left: selBox.left, top: selBox.navH, width: selBox.width, height: `calc(100vh - ${selBox.navH}px)`, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, pointerEvents: 'none' }}>
              <div className="v2-modal" onClick={(e) => e.stopPropagation()} style={{ width: 860, height: 'calc(100vh - 180px)', pointerEvents: 'auto' }}>
              <div className="v2-md-head">
                <div style={{ minWidth: 0 }}>
                  <div className="t" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sel.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--p-t3)', fontWeight: 400, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sel.provider} · {sel.type}</div>
                </div>
                <button className="v2-md-close" onClick={() => setSel(null)}>✕</button>
              </div>
              <div className="v2-md-body" style={{ paddingTop: 40, paddingBottom: 40, flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
                <div style={{ margin: 'auto 0' }}>
                {sel.description && (
                  <div style={{ background: 'var(--p-fill)', borderRadius: 11, padding: '11px 14px', fontSize: 12.5, color: 'var(--p-t2)', lineHeight: 1.7, marginBottom: 16 }}>{sel.description}</div>
                )}
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--aink)', margin: '2px 0 7px' }}>调用前提</div>
                <div style={{ fontSize: 12.5, color: 'var(--p-t2)', lineHeight: 1.8, marginBottom: 14 }}>
                  · 本平台模型经<b>统一网关代理</b>调用，各学院智能体默认使用平台当前生效模型（后台可切换），无需自行申请密钥<br />
                  · 教师个人开发场景如需直连 API，请联系<b>信息化与数据服务中心</b>（dcc@wxut.edu.cn）开通 API Key 与调用权限<br />
                  · 下述示例中的 <code style={{ background: 'var(--p-fill)', borderRadius: 4, padding: '1px 6px', fontSize: 11.5 }}>model</code> 参数以实际调用模型名为准{apiModelOf(sel) !== sel.name ? <>（本页显示名称为 {sel.name}，API 调用模型名为 {apiModelOf(sel)}）</> : '，与模型名一致'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '2px 0 7px' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--aink)' }}>请求示例（OpenAI 兼容）</div>
                  <span className="v2-link" style={{ fontSize: 12 }} onClick={() => doCopy(models[0] ? curlOf(sel) : '', 'req')}>{copied === 'req' ? '已复制' : '复制'}</span>
                </div>
                <div className="v2-api-code"><pre>{curlOf(sel)}</pre></div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '14px 0 7px' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--aink)' }}>响应示例（流式截断）</div>
                  <span className="v2-link" style={{ fontSize: 12 }} onClick={() => doCopy(respOf(sel), 'resp')}>{copied === 'resp' ? '已复制' : '复制'}</span>
                </div>
                <div className="v2-api-code"><pre>{respOf(sel)}</pre></div>
                </div>
              </div>
            </div>
            </div>
          </>
        )}
        <div className="v2-banner" style={{ marginTop: 22 }}>
          <div className="ic"><Icon name="doclog" size={26} /></div>
          <div>
            <div className="t">学院如何接入模型能力？</div>
            <div className="d">模型池面向全校开放：既包括<b>学校本地部署</b>的通用与垂类模型，也包括<b>外部合作伙伴</b>提供的模型服务。各学院如有专业垂类模型建设或模型调用需求，可联系<b>信息化与数据服务中心</b>提出申请，我们将协助完成评估、接入与智能体挂载。</div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ============ 开发平台 landing ============ */
/* ============ 开发平台使用指南（Dify 真实操作流程） ============ */
function DevGuide({ onClose, toast }) {
  const steps = [
    { no: '01', t: '提交开通申请', ic: 'doclog', body: [
      ['联系信息化与数据服务中心', '邮箱 dcc@wxut.edu.cn，说明：所在学院/部门、联系人、拟开发的智能体名称与业务场景、预期服务对象。'],
      ['等待评估', '中心会对场景进行评估（模型资源、数据边界、安全合规），一般 1–3 个工作日回复。'],
      ['开通权限', '评估通过后，管理员在 AI 中台为申请人开通开发平台权限（dev.entry），无需另行注册开发平台账号。'],
    ]},
    { no: '02', t: '登录开发平台', ic: 'users', body: [
      ['进入平台', '在 AI 中台「智能体开发平台」页点击「进入开发平台」，经学校统一身份认证免密跳转 aiagent.wxut.edu.cn，建议使用 Chrome / Edge。'],
      ['统一身份认证', '无需输入额外账号密码；未开通开发平台权限的账号无法进入，需先提交开通申请。'],
      ['进入工作室', '登录后进入「工作室」，即可看到本单位的空白应用与已有应用。'],
    ]},
    { no: '03', t: '创建应用', ic: 'plus', body: [
      ['新建空白应用', '工作室 → 「创建空白应用」→ 选择类型：Chatbot（对话助手，最常用）/ Agent（自主调用工具）/ 工作流（多步骤流程）。'],
      ['填写应用信息', '应用名称建议带学院/业务前缀（如"机械学院-课程答疑"），便于后续审核与上架。'],
      ['选择编排方式', '基础编排适合简单问答；Chatflow 适合多轮对话与分支场景。'],
    ]},
    { no: '04', t: '编排与配置', ic: 'code', body: [
      ['提示词（Prompt）', '在「编排」页编写系统提示词，定义智能体的角色、回答边界与语气。这是效果的根基，建议写清"你是谁/服务谁/怎么答/不答什么"。'],
      ['接入模型', '平台默认模型为后台统一配置（当前生效模型见「模型服务」），无需自行申请密钥；高级场景可联系中心调整。'],
      ['挂载知识库', '「上下文」→ 添加知识库：上传课件/制度文件等（支持 PDF、Word/DOCX、TXT、Markdown），平台自动分段向量化，让智能体基于你的资料回答。'],
      ['添加工具', '如需查询学校数据，可联系中心接入 MCP 查询服务（如学院学生数据 query-xxx 系列）。'],
    ]},
    { no: '05', t: '调试与预览', ic: 'search', body: [
      ['右侧预览', '编排页右侧可实时对话调试，逐轮验证回答效果。'],
      ['查看引用', '挂载知识库后，回答会标注引用来源，点击可核对原文。'],
      ['迭代提示词', '根据调试结果反复修改提示词与知识库，直到效果稳定。'],
    ]},
    { no: '06', t: '发布与上架广场', ic: 'heart', body: [
      ['发布应用', '调试完成后点「发布」，应用即在平台内可用，可通过链接分享给同事试用。'],
      ['申请上架广场', '如需面向全校师生，联系信息化与数据服务中心（dcc@wxut.edu.cn）登记：应用名称、图标、分类、一句话描述。'],
      ['审核上线', '中心审核通过后，应用卡片将出现在 AI中台智能体广场，全校可点开使用。'],
    ]},
  ];
  const faqs = [
    ['开发平台和 AI中台是什么关系？', 'AI中台（智能体广场）是全校师生的使用入口；开发平台是面向开发者的编排工具。你在开发平台创建的应用，经审核后可上架到广场供全校使用。'],
    ['我没有编程基础，能用吗？', '可以。平台是可视化编排（写提示词、拖节点），无需写代码；复杂逻辑建议先从 Chatbot + 知识库做起。'],
    ['能调用学校的数据吗？', '可以。学生/教师/科研等数据查询已封装为 MCP 服务（如各学院 query-xxx），联系中心评估接入；敏感数据有权限边界。'],
    ['上架广场需要什么条件？', '应用有明确服务对象与场景、回答准确无违规内容、经所在单位同意。中心审核内容与安全性后上架。'],
    ['费用与资源限制？', '公测期间免费；平台统一提供模型算力，暂不对单个应用限额，如有大流量场景请提前与中心沟通。'],
  ];
  return (
    <div className="v2-body" style={{ maxWidth: 1000 }}>
      <button className="v2-btn ghost" onClick={onClose} style={{ marginBottom: 14 }}>← 返回平台介绍</button>
      <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--aink)' }}>使用指南</div>
      <p style={{ fontSize: 13, color: 'var(--p-t3)', margin: '4px 0 22px' }}>从申请开通到上架广场的完整流程 · 基于智能体开发平台（aiagent.wxut.edu.cn）实际操作整理</p>

      {steps.map((st) => (
        <div key={st.no} className="v2-card" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 11, background: 'var(--el-primary-l9)', color: 'var(--el-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{st.no}</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--aink)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon name={st.ic} size={18} /> {st.t}
            </div>
          </div>
          <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
            {st.body.map(([k, v], i) => (
              <div key={i} style={{ display: 'flex', gap: 10, fontSize: 13, lineHeight: 1.75 }}>
                <span style={{ color: 'var(--el-primary)', fontWeight: 600, whiteSpace: 'nowrap', minWidth: 110 }}>{k}</span>
                <span style={{ color: 'var(--p-t2)' }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      ))}

      <div style={{ fontSize: 19, fontWeight: 700, color: 'var(--aink)', margin: '30px 0 14px' }}>常见问题</div>
      <div className="v2-card">
        {faqs.map(([q, a], i) => (
          <div key={i} style={{ padding: '13px 0', borderBottom: i < faqs.length - 1 ? '1px solid #F3F6FA' : 'none' }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--aink)' }}><span style={{ color: 'var(--el-primary)' }}>Q{i + 1}</span>　{q}</div>
            <div style={{ fontSize: 12.5, color: 'var(--p-t3)', marginTop: 6, paddingLeft: 30, lineHeight: 1.75 }}>{a}</div>
          </div>
        ))}
      </div>

      <div className="v2-notice warn" style={{ marginTop: 18 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span>
        <span>本指南基于平台当前版本整理，功能迭代后以平台内实际界面为准；遇到问题可联系信息化与数据服务中心（dcc@wxut.edu.cn）。</span>
      </div>
    </div>
  );
}

function Dev({ toast, onGuide, onEnter }) {
  const feats = [
    ['code', '可视化编排', '拖拽节点搭建工作流，条件分支、循环、并行皆可编排，所见即所得。'],
    ['chip', '模型自由选择', '接入平台模型池：本地部署的通用与垂类模型、外部合作模型，按需调用。'],
    ['book', '知识库挂载', '上传课件、制度文件等资料构建专属知识库，让智能体带着你的资料回答。'],
    ['spark', '调试与预览', '实时预览对话效果，逐节点查看输入输出，调试通过再发布。'],
    ['heart', '上架智能体广场', '开发完成的应用经审核后可上架广场，供全校师生使用，成果全校共享。'],
    ['gear', '统一身份认证', '学校统一身份认证单点登录，账号权限由信息化与数据服务中心统一管理。'],
  ];
  const steps = [
    ['01', '提交开通申请', '各学院、部门如有开发需求，请联系信息化与数据服务中心（邮箱 dcc@wxut.edu.cn），说明单位、联系人、拟开发的智能体场景与预期用途。'],
    ['02', '评估与开通', '中心对场景进行评估，确认模型资源与数据边界；通过后在 AI 中台为申请人开通开发平台权限（dev.entry）与工作空间。'],
    ['03', '开发与调试', '点击「进入开发平台」经学校统一身份认证免密进入后，创建应用、编排工作流、配置提示词与知识库，实时预览调试效果。'],
    ['04', '审核上架', '调试完成后提交审核；审核通过即可上架智能体广场，供全校师生使用。'],
  ];
  return (
    <>
      <div className="v2-hero" style={{ background: 'linear-gradient(135deg,#f6f9ff,#fff 55%,#f0f5ff)', textAlign: 'left' }}>
        <div className="v2-hero-inner" style={{ gridTemplateColumns: '1.15fr 1fr', gap: 44, alignItems: 'center' }}>
          <div>
            <div className="v2-kicker">AGENT DEVELOPMENT PLATFORM</div>
            <h1 style={{ fontSize: 32 }}>智能体开发平台</h1>
            <p className="sub" style={{ maxWidth: 560, marginTop: 12, fontSize: 14.5, lineHeight: 1.85 }}>
              面向全校师生的智能体可视化编排平台 —— 无需编程，像搭积木一样创建属于自己的 AI 应用：编排流程、配置提示词、挂载知识库、调试预览，一步到位。
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 26, flexWrap: 'wrap' }}>
              <button className="v2-btn lg" onClick={onEnter}>进入开发平台 →</button>
              <button className="v2-btn ghost lg" onClick={onGuide}>使用指南</button>
              <span style={{ fontSize: 11.5, color: 'var(--p-t4)' }}>已开通权限 · 统一身份认证免密进入</span>
            </div>
          </div>
          <div style={{ background: 'var(--p-surface)', border: '1px solid var(--p-line2)', borderRadius: 16, boxShadow: '0 24px 60px #1a315224', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#F8FAFC', borderBottom: '1px solid var(--p-line)', padding: '10px 14px' }}>
              <i style={{ width: 9, height: 9, borderRadius: '50%', background: '#FCA5A5' }} />
              <i style={{ width: 9, height: 9, borderRadius: '50%', background: '#FCD34D' }} />
              <i style={{ width: 9, height: 9, borderRadius: '50%', background: '#86EFAC' }} />
              <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--p-t4)', fontFamily: 'ui-monospace,Menlo,monospace' }}>aiagent.wxut.edu.cn/apps</span>
            </div>
            <div style={{ padding: '20px 22px 22px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              {[['⌨', '开始', '输入问题'], ['◈', '大模型', '后台当前模型'], ['▤', '知识库', '课程资料 · 制度文件'], ['✓', '回答', '带原文出处']].map(([ic, t, d], i) => (
                <React.Fragment key={i}>
                  {i > 0 && <div style={{ color: '#B6C4DB', fontSize: 15, lineHeight: 1.5, margin: '2px 0' }}>↓</div>}
                  <div style={{
                    width: 230, border: '1.5px solid var(--p-line2)', background: '#FDFEFF', borderRadius: 11,
                    padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10,
                    boxShadow: '0 3px 10px #1a31520d', transform: i % 2 === 1 ? 'translateX(26px)' : (i === 2 ? 'translateX(-26px)' : 'none'),
                  }}>
                    <span style={{ width: 28, height: 28, borderRadius: 8, background: 'var(--el-primary-l9)', color: 'var(--el-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, flexShrink: 0 }}>{ic}</span>
                    <div><div style={{ fontSize: 13, fontWeight: 600, color: 'var(--aink)', lineHeight: 1.3 }}>{t}</div><div style={{ fontSize: 10.5, color: 'var(--p-t4)' }}>{d}</div></div>
                  </div>
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="v2-body" style={{ maxWidth: 1160 }}>
        <div style={{ fontSize: 19, fontWeight: 700, color: 'var(--aink)', margin: '36px 0 18px' }}>平台能做什么</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 16 }}>
          {feats.map(([ic, t, d], i) => (
            <div key={i} className="v2-card">
              <div style={{ color: 'var(--el-primary)', display: 'flex', marginBottom: 11 }}><Icon name={ic} size={22} /></div>
              <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--aink)' }}>{t}</div>
              <div style={{ fontSize: 12.5, color: 'var(--p-t3)', marginTop: 6, lineHeight: 1.7 }}>{d}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 19, fontWeight: 700, color: 'var(--aink)', margin: '40px 0 18px' }}>如何开通使用</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14 }}>
          {steps.map(([no, t, d]) => (
            <div key={no} className="v2-card" style={{ padding: 18 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--el-primary)', letterSpacing: 2 }}>{no}</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--aink)', marginTop: 8 }}>{t}</div>
              <div style={{ fontSize: 12, color: 'var(--p-t3)', marginTop: 7, lineHeight: 1.75 }}>{d}</div>
            </div>
          ))}
        </div>
        <div className="v2-notice warn" style={{ marginTop: 16 }}>
          <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span>
          <span><b>平台实行申请开通制：</b>智能体开发平台不对全员默认开放，需由所在学院 / 部门向信息化与数据服务中心提出申请，开通后使用学校统一身份认证免密登录。个人开发爱好者可先在「知识库中心」体验文档问答能力，有正式场景再申请开发者权限。</span>
        </div>
        <div style={{ background: 'linear-gradient(135deg,#1e3a8a,#3B82F6)', borderRadius: 18, padding: 36, textAlign: 'center', color: '#fff', marginTop: 40 }}>
          <div style={{ fontSize: 20, fontWeight: 700 }}>准备好创建你的第一个智能体了吗？</div>
          <div style={{ fontSize: 13, opacity: .85, marginTop: 8 }}>联系信息化与数据服务中心开通权限 · dcc@wxut.edu.cn</div>
          <button className="v2-btn lg" style={{ marginTop: 18, background: '#fff', color: 'var(--el-primary-d2)' }} onClick={onEnter}>进入开发平台 →</button>
        </div>
      </div>
    </>
  );
}

/* ============ 操作指南（指南枢纽：平台上手 + 开发平台指南入口） ============ */
function GuideHub({ showDev = true }) {
  return (
    <>
      <div className="v2-sec-head"><h2>操作指南</h2><p>平台三步上手 · 完整图文指南与{showDev ? '开发平台使用指南' : '常见问题与入口说明'}</p></div>
      <div className="v2-body" style={{ maxWidth: 900 }}>
        <div className="v2-banner">
          <div className="ic"><Icon name="book" size={26} /></div>
          <div>
            <div className="t">三步上手 AI中台</div>
            <div className="d">① 使用统一身份认证登录（游客可先浏览广场与模型服务） → ② 在智能体广场选一个智能体：查学院数据、问制度、聊就业 → ③ 按需深入：知识库中心文档问答 · AI 数据洞察工作台 · AI 教师工作台。</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, marginTop: 16 }}>
          <div className="v2-card" style={{ cursor: 'pointer' }} onClick={() => window.open('/v2/guide', '_blank')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#EEF2FF', color: 'var(--el-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="book" size={19} /></div>
              <div><div className="ct">AI 中台 · 完整操作指南（图文版）</div><div className="cs">面向全体师生与业务部门</div></div>
            </div>
            <div style={{ fontSize: 13, color: 'var(--p-t2)', marginTop: 12, lineHeight: 1.7 }}>
              覆盖全部已发布智能体、AI 数据洞察、AI 教师工作台、模型服务、知识库中心与开发平台，含线上界面截图、操作步骤、口径说明与常见问题，可在线阅读。
            </div>
            <div className="lnk" style={{ marginTop: 12 }}>打开完整指南（新窗口）→</div>
          </div>
          {showDev && (
            <div className="v2-card" style={{ cursor: 'pointer' }} onClick={() => { window.location.hash = '#/dev'; window.scrollTo(0, 0); }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: '#EEF2FF', color: 'var(--el-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="code" size={19} /></div>
                <div><div className="ct">智能体开发平台 · 使用指南</div><div className="cs">面向开发者与各部门</div></div>
              </div>
              <div style={{ fontSize: 13, color: 'var(--p-t2)', marginTop: 12, lineHeight: 1.7 }}>
                从申请开通到上架广场的完整路径：联系信息化与数据服务中心申请开发者账号 → 登录平台 → 创建应用 → 可视化编排（提示词 / 知识库挂载 / MCP 数据接入）→ 调试预览 → 审核上架智能体广场。入口见「智能体开发平台」页内使用指南。
              </div>
              <div className="lnk" style={{ marginTop: 12 }}>进入智能体开发平台 →</div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/* ============ 简单内容页（campus/about 建设中；guide 走指南枢纽） ============ */
/* 数智化校园 · 建设规划（真实内容页） */
function CampusPage() {
  const lines = [
    { ic: 'cap', tone: 'ln-blue', t: '教学', d: '学习答疑、课程与实训辅导类智能体统一在广场获取，把 AI 助手带进课堂与自习。' },
    { ic: 'flask', tone: 'ln-violet', t: '科研', d: '文献检索、数据分析与科研数据查询（论文 / 横向），为教师科研提供数据与分析支撑。' },
    { ic: 'clipboard', tone: 'ln-amber', t: '管理', d: '智能填报、AI 数据洞察、制度问答，把重复性事务交给 AI，为管理与学工条线减负。' },
    { ic: 'headset', tone: 'ln-green', t: '服务', d: '制度与办事流程问答、校园生活指引，让师生"问一次就办成"。' },
  ];
  const guide = [
    { ic: 'spark', t: '校本大模型', d: '学校自有基础模型，统一模型底座', tone: 'g-blue',
      long: '以学校自有数据与校情知识为基础建设校本基础模型，统一模型底座，让模型更懂校情、更贴合业务流程。',
      tags: ['统一模型底座', '校情知识增强', '阶段三建设'] },
    { ic: 'college', t: '垂域大模型', d: '教学 · 科研 · 管理 · 服务领域模型', tone: 'g-violet',
      long: '面向教学、科研、管理、服务四类场景建设领域模型，把通用模型能力沉淀为可复用的业务能力。',
      tags: ['教学', '科研', '管理', '服务'] },
    { ic: 'monitor', t: '超级智能门户', d: '统一入口 · 一站式服务', tone: 'g-indigo',
      long: '以 XixiBuddy 校园 AI 门户为统一入口，定位校内的 WorkBuddy：把本地文件处理、办公文档生成、数据分析与中台 RAG、MCP、智能体、办事能力汇聚到一个窗口，结合校本大模型在校内闭环完成。',
      tags: ['XixiBuddy 校园 AI 门户', '校内 WorkBuddy', '阶段三规划'] },
    { ic: 'network', t: '智能体集群', d: '场景智能体矩阵协同调度', tone: 'g-green',
      long: '建设场景智能体矩阵与统一调度能力，从智能体广场、开放接入到多智能体协同，覆盖教学、科研、管理、服务全场景。',
      tags: ['智能体广场', '开放接入', '矩阵协同'] },
  ];
  const landed = [
    { ic: 'spark', t: '智能体广场', cat: 'entry', d: '聚合全校智能体，按学院与场景分类，一处入口即用。' },
    { ic: 'chip', t: '模型服务', tag: '仅部门业务', cat: 'know', d: '统一接入校内与云端模型，目前只对部门业务开放，不对个人业务开放；下一阶段逐步面向个人开放。' },
    { ic: 'college', t: 'RAG 知识库', cat: 'know', d: '制度、校情等知识入库，混合检索 + 重排，回答附原文出处。' },
    { ic: 'chat', t: 'MCP 数据服务', cat: 'data', d: '学院学生数据经 MCP 工具实时查询，随权限返回本校 / 本院数据。' },
    { ic: 'network', t: '全校数据查询', cat: 'data', d: '面向校领导与管理部门，跨学院汇总数据一问即得。' },
    { ic: 'chart', t: 'AI 数据洞察', cat: 'data', d: '资助 / 安全 / 学业 / 心理 / 就业五个分析工作台试点，面向校领导以红黄绿灯识别关注线索。' },
    { ic: 'doclog', t: '智能填报与材料起草', cat: 'work', d: '数仓字段自动带出、材料 AI 起草、按原版式一键导出 Word。' },
    { ic: 'book', t: '知识库中心', cat: 'know', d: '学校制度与办事指南结构化知识库，支持问答并附原文出处。' },
    { ic: 'shield', t: '权限与安全', cat: 'work', d: '统一身份认证与数据范围管控，敏感数据按角色可见、只读访问。' },
    { ic: 'plug', t: '开放接入', cat: 'work', d: '面向开发者的智能体开发平台，审核上架后进入广场复用。' },
  ];
  const landedCats = [
    { k: 'all', t: '全部' },
    { k: 'entry', t: '智能入口' },
    { k: 'know', t: '模型与知识' },
    { k: 'data', t: '数据与分析' },
    { k: 'work', t: '办事与平台' },
  ];
  const stages = [
    {
      step: '阶段一', status: '已上线', tone: 'ok', ic: 'book', short: 'AI 中台底座 + RAG 与智能体',
      t: '建成 AI 中台底座 + RAG 助手与智能体',
      d: '完成统一认证、数据中台、算力模型与安全权限等底座能力，建成 RAG 知识库、MCP 数据服务、智能体广场与知识库中心；先用 RAG 问答与场景智能体解决"问得到、查得准"。',
      pts: ['统一底座：CAS + 数据中台 + 模型算力', 'RAG 知识库 + MCP 数据服务', '智能体广场 + 开发平台 + 权限安全'],
      insight: { tag: '试点 · 校领导看板', short: '试点 · 面向校领导', d: '资助、安全、学业、心理、就业五个分析工作台试点上线，面向校领导与管理决策部门，用红黄绿灯识别关注线索，先让管理层"看得见、看得早"。' },
    },
    {
      step: '阶段二', status: '测试中', tone: 'blue', ic: 'chat', short: 'AI 办事对话',
      t: 'AI 办事对话：RAG + MCP + 业务系统',
      d: '面向教师的统一办事入口：理解办事诉求 → RAG 找制度依据 → MCP 查本人与院内数据 → 给出办理路径并跳转对应业务系统，从"问得到"走向"办得成"。',
      pts: ['制度规则与材料清单', '本人 / 院内数据联动', '直达业务系统办理入口'],
      insight: { tag: '扩面 · 学院与职能部门', short: '扩面 · 学院与职能部门', d: '洞察按学院数据范围下放，学院领导与辅导员查看本院关注线索，并与 AI 办事对话联动，从"发现问题"走向"跟进办理"。' },
    },
    {
      step: '阶段三', status: '规划中', tone: 'mid', ic: 'monitor', short: '校本大模型 + 垂域大模型',
      t: '校本大模型 + 垂域大模型：建设学校自有模型底座',
      d: '建设学校自有的校本大模型，面向教学、科研、管理、服务建设垂域大模型，形成“校本大模型 + 垂域大模型”的模型底座；同时推出 XixiBuddy 校园 AI 门户桌面客户端——校内的 WorkBuddy：具备本地文件处理、文档 / 表格 / PPT 生成、数据分析、连接器与多智能体协作能力，结合校本大模型与中台 RAG、MCP、办事能力，一个窗口完成跨场景工作，数据不出校、安全隐私可控。',
      pts: ['校本大模型：学校自有基础模型', '垂域大模型：教学 / 科研 / 管理 / 服务', 'XixiBuddy：校内 WorkBuddy · 一个窗口什么问题都能问'],
      insight: { tag: '深化 · 全员与主动预警', short: '深化 · 全员与主动预警', d: '结合校本大模型与 XixiBuddy，洞察从"看板查看"升级为"主动提醒 + 追问分析"：趋势异常自动预警、一键生成分析简报，在权限范围内随时追问本人相关数据。' },
    },
  ];
  const foundations = [
    { ic: 'shield', t: '统一身份认证（CAS）' },
    { ic: 'network', t: '校园数据中台' },
    { ic: 'spark', t: '智算算力与模型服务' },
    { ic: 'book', t: 'RAG 知识库' },
    { ic: 'chat', t: 'MCP 数据服务' },
    { ic: 'college', t: '智能体广场与开发平台' },
    { ic: 'doclog', t: '智能填报与数据洞察' },
    { ic: 'plug', t: '权限与安全体系' },
  ];
  const supports = [
    {
      stage: '支撑阶段二 · AI 办事对话', tone: 'blue',
      items: [
        ['RAG 知识库', '制度依据与材料清单'],
        ['MCP 数据服务', '本人 / 院内数据实时查询'],
        ['统一认证与权限', '身份校验与业务系统跳转'],
        ['模型服务与编排', '办事意图理解与多步任务'],
      ],
    },
    {
      stage: '支撑阶段三 · XixiBuddy', tone: 'mid',
      items: [
        ['RAG + MCP + 智能体', '桌面端一个窗口直接调用'],
        ['统一认证与数据范围', '桌面登录与分级数据权限'],
        ['模型与算力统一入口', '多模型路由与推理支撑'],
        ['知识 / 插件 / 工具生态', '中台能力持续扩展复用'],
      ],
    },
  ];
  const planned = [
    { ic: 'chat', tone: 'm-blue', t: 'AI 办事对话', tag: '测试中', stage: '阶段二', d: '面向教师的办事助手，结合 RAG 制度知识库、MCP 校内数据查询与业务系统跳转，给出办理指引并直达办理入口。', feats: ['制度规则与材料清单', 'MCP 查本人 / 院内数据', '直达业务系统办理'] },
    { ic: 'cap', tone: 'm-amber', t: 'AI 教学工作台', tag: '规划中', stage: '阶段三', d: '面向教师教学全流程的工作台，覆盖备课、教学材料与课程事务，把重复性教学工作交给 AI。', feats: ['备课与教学材料', '课程事务协同', '教学数据联动'] },
    { ic: 'spark', tone: 'm-blue', t: '校本大模型', tag: '规划中', stage: '阶段三', d: '建设校本大模型与垂域大模型，形成学校自有模型底座，支撑超级智能门户与智能体集群，让模型更懂校情、更贴合业务。', feats: ['校本大模型', '教学 / 科研 / 管理 / 服务垂域模型', '统一模型底座'] },
    { ic: 'chip', tone: 'm-violet', t: '新模型服务', tag: '规划中', stage: '阶段三', d: '在现有模型服务基础上升级：在服务部门业务的基础上，下一阶段逐步面向个人开放；统一接入校内与云端模型，支持多模型路由、推理档位与用量成本可视化。', feats: ['逐步面向个人开放', '校内 + 云端模型', '多模型路由与成本可视'] },
  ];
  const wbCaps = [
    { ic: 'doclog', t: '本地文件与办公自动化', d: '授权访问本地文件夹，单条指令批量处理文件、整理资料、归档重命名，把重复事务交给 AI 自动完成。' },
    { ic: 'book', t: '文档 · 表格 · PPT 生成', d: '一句话生成通知、报告、表格与演示文稿，按学校原版式导出 Word / Excel / PPT 等成果文件。' },
    { ic: 'chart', t: '数据分析与可视化', d: '对接校内数据，自动拆解指标、生成图表与分析结论，让数据直接变成可用的决策依据。' },
    { ic: 'plug', t: '连接器 · 接入校内系统', d: '通过 MCP 连接知识库、数据服务与办事系统，让 AI 拿得到授权数据、调得动业务能力。' },
    { ic: 'clipboard', t: '技能 · 专家 · 专家团', d: '把学校标准流程沉淀为可复用技能，按专业角色分工，复杂任务由多个智能体协同交付。' },
    { ic: 'monitor', t: '定时任务与长期记忆', d: '按日 / 按周自动生成简报、巡检与汇总，记住使用习惯与常用资料，越用越顺手。' },
  ];
  const demo = [
    { k: '问制度', q: '这个规定，我怎么理解？', s: 'RAG 知识库 · 回答附原文出处' },
    { k: '查数据', q: '我们学院现在有多少学生？', s: 'MCP 数据服务 · 按权限返回本院数据' },
    { k: '写材料', q: '帮我起草一份通知', s: '材料起草 · 按原版式导出 Word' },
    { k: '办事情', q: '这件事该去哪里办？', s: '办事对话 · 给出办理路径并直达入口' },
  ];
  const toc = [
    { id: 'cp-sec-guide', t: '指导思想' },
    { id: 'cp-sec-road', t: '演进路线' },
    { id: 'cp-sec-base', t: '底座能力' },
    { id: 'cp-sec-plan', t: '在建规划' },
    { id: 'cp-sec-lines', t: '应用主线' },
    { id: 'cp-sec-landed', t: '已落地能力' },
  ];
  const [guideIdx, setGuideIdx] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);
  const [demoIdx, setDemoIdx] = useState(0);
  const [landFilter, setLandFilter] = useState('all');
  const [activeSec, setActiveSec] = useState('cp-sec-guide');
  const wrapRef = useRef(null);
  const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll('.cp-reveal'));
    if (!('IntersectionObserver' in window) || reduceMotion()) {
      items.forEach((x) => x.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -5% 0px' });
    items.forEach((x) => io.observe(x));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        let cur = toc[0].id;
        for (const t of toc) {
          const el = document.getElementById(t.id);
          if (el && el.getBoundingClientRect().top <= 150) cur = t.id;
        }
        setActiveSec(cur);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const jump = (id) => {
    setActiveSec(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  const curGuide = guide[guideIdx];
  const curStage = stages[stageIdx];
  const curDemo = demo[demoIdx];
  const shownLanded = landFilter === 'all' ? landed : landed.filter((m) => m.cat === landFilter);
  return (
    <div className="v2-body cp-wrap" ref={wrapRef}>
      <section className="cp-hero">
        <div className="cp-hero-main">
          <div className="cp-kicker"><span className="cp-kicker-line" />WXUT AI CENTER · 建设规划</div>
          <h1>从一次问答，<br /><em>到一个窗口</em></h1>
          <p>以锡职大 AI 中台为统一底座，从 RAG 对话助手到业务智能体，再到校内的 WorkBuddy——XixiBuddy 校园 AI 门户，让 AI 一步一步走进教学、科研、管理与服务的每个环节。</p>
          <div className="cp-legend">
            <span className="cp-legend-item"><i className="dot ok" />已上线 1</span>
            <span className="cp-legend-item"><i className="dot blue" />测试中 1</span>
            <span className="cp-legend-item"><i className="dot mid" />规划中 2</span>
            <span className="cp-legend-note">锡职大 AI 中台 · 信息化与数据服务中心</span>
          </div>
        </div>
        <div className="cp-hero-side" aria-hidden="true">
          <div className="cp-panel-top">
            <span className="cp-panel-dots"><i /><i /><i /></span>
            <span className="cp-panel-title">能力演进全景</span>
            <span className="cp-panel-year">2026</span>
          </div>
          <div className="cp-ladder">
            <div className="cp-rung r3">
              <span className="cp-rung-badge">规划中</span>
              <div className="cp-rung-body"><b>XixiBuddy · 一个窗口什么问题都能问</b><small>校本大模型 + 垂域大模型</small></div>
              <Icon name="monitor" size={18} />
            </div>
            <div className="cp-rung r2">
              <span className="cp-rung-badge">测试中</span>
              <div className="cp-rung-body"><b>AI 办事对话</b><small>RAG + MCP + 业务系统</small></div>
              <Icon name="chat" size={18} />
            </div>
            <div className="cp-rung r1">
              <span className="cp-rung-badge">已上线</span>
              <div className="cp-rung-body"><b>RAG 助手 + 智能体</b><small>问得到 · 查得准</small></div>
              <Icon name="book" size={18} />
            </div>
          </div>
          <div className="cp-panel-foot"><span>统一底座</span><b>锡职大 AI 中台</b><span>CAS · 数据中台 · 智算算力</span></div>
        </div>
      </section>

      <nav className="cp-toc" aria-label="页面导航">
        <div className="cp-toc-in">
          {toc.map((t) => (
            <button
              type="button"
              key={t.id}
              className={`cp-toc-btn${activeSec === t.id ? ' on' : ''}`}
              aria-current={activeSec === t.id ? 'location' : undefined}
              onClick={() => jump(t.id)}
            >{t.t}</button>
          ))}
        </div>
      </nav>

      <div className="cp-guide cp-reveal cp-sec" id="cp-sec-guide">
        <div className="cp-guide-head">
          <div>
            <div className="cp-eyebrow">建设指导思想</div>
            <h2 className="cp-guide-t">构建“立体式智慧校园生态”</h2>
          </div>
          <span className="cp-guide-driver"><Icon name="target" size={14} />新一轮双高建设任务驱动</span>
        </div>
        <p className="cp-guide-lead">以新一轮双高建设任务为驱动，推动人工智能与教育教学深度融合，构建<span className="cp-guide-kw">“校本大模型 + 垂域大模型 + 超级智能门户 + 智能体集群”</span>的建设框架，让 AI 成为教学、科研、管理与服务的新基础设施。</p>
        <div className="cp-guide-flow" role="tablist" aria-label="建设框架">
          {guide.map((g, i) => (
            <React.Fragment key={g.t}>
              {i > 0 && <span className="cp-guide-op" aria-hidden="true">+</span>}
              <button
                type="button"
                role="tab"
                aria-selected={guideIdx === i}
                className={`cp-guide-node ${g.tone}${guideIdx === i ? ' on' : ''}`}
                onClick={() => setGuideIdx(i)}
              >
                <span className="cp-guide-node-ic"><Icon name={g.ic} size={17} /></span>
                <b>{g.t}</b>
                <small>{g.d}</small>
              </button>
            </React.Fragment>
          ))}
        </div>
        <div className={`cp-guide-detail ${curGuide.tone}`} key={curGuide.t}>
          <span className="cp-guide-detail-ic"><Icon name={curGuide.ic} size={20} /></span>
          <div className="cp-guide-detail-b">
            <div className="cp-guide-detail-k">组成部分 {guideIdx + 1} / {guide.length}</div>
            <div className="cp-guide-detail-t">{curGuide.t}</div>
            <p>{curGuide.long}</p>
          </div>
          <div className="cp-guide-detail-tags">
            {curGuide.tags.map((x) => <span key={x}>{x}</span>)}
          </div>
        </div>
      </div>

      <div className="cp-reveal cp-sec" id="cp-sec-road">
        <div className="cp-sec-head">
          <div><div className="cp-eyebrow">演进路线</div><h2 className="cp-h2">三个阶段，一条主线</h2></div>
          <span className="cp-sec-note">从“问得到”到“办得成”，再到“什么问题都能问”</span>
        </div>
        <div className="cp-steps" role="tablist" aria-label="演进阶段">
          {stages.map((s, i) => (
            <button
              type="button"
              role="tab"
              aria-selected={stageIdx === i}
              className={`cp-step st-${s.tone}${stageIdx === i ? ' on' : ''}`}
              key={s.step}
              onClick={() => setStageIdx(i)}
            >
              <span className="cp-step-no">0{i + 1}</span>
              <span className="cp-step-main">
                <span className="cp-step-meta">{s.step}<span className={`cp-status ${s.tone}`}><i />{s.status}</span></span>
                <b>{s.short}</b>
              </span>
              <span className="cp-step-ic"><Icon name={s.ic} size={17} /></span>
            </button>
          ))}
        </div>
        <div className={`cp-stage-panel st-${curStage.tone}`} key={curStage.step}>
          <div className="cp-sp-main">
            <div className="cp-sp-top">
              <span className="cp-sp-ic"><Icon name={curStage.ic} size={20} /></span>
              <div>
                <div className="cp-sp-meta">{curStage.step}<span className={`cp-status ${curStage.tone}`}><i />{curStage.status}</span></div>
                <h3 className="cp-sp-title">{curStage.t}</h3>
              </div>
            </div>
            <p className="cp-sp-desc">{curStage.d}</p>
            <div className="cp-sp-insight">
              <span className="cp-sp-insight-ic"><Icon name="chart" size={16} /></span>
              <div>
                <div className="cp-sp-insight-k">AI 数据洞察 · {curStage.insight.tag}</div>
                <p>{curStage.insight.d}</p>
              </div>
            </div>
          </div>
          <div className="cp-sp-side">
            <div className="cp-sp-side-t">关键建设内容</div>
            <div className="cp-stage-pts">
              {curStage.pts.map((p) => <span key={p}><Icon name="check" size={12} />{p}</span>)}
            </div>
            <div className="cp-sp-nav">
              <button type="button" className="cp-sp-arrow" onClick={() => setStageIdx((i) => Math.max(0, i - 1))} disabled={stageIdx === 0}>← 上一阶段</button>
              <span className="cp-sp-count">0{stageIdx + 1} / 0{stages.length}</span>
              <button type="button" className="cp-sp-arrow" onClick={() => setStageIdx((i) => Math.min(stages.length - 1, i + 1))} disabled={stageIdx === stages.length - 1}>下一阶段 →</button>
            </div>
          </div>
        </div>
        <div className="cp-insight-strip">
          <div className="cp-insight-strip-h"><Icon name="chart" size={15} />AI 数据洞察：贯穿三个阶段的演进</div>
          <div className="cp-insight-steps">
            {stages.map((s, i) => (
              <button
                type="button"
                key={s.step}
                className={`cp-insight-step st-${s.tone}${stageIdx === i ? ' on' : ''}`}
                aria-pressed={stageIdx === i}
                onClick={() => setStageIdx(i)}
              >
                <span className="cp-insight-step-no">0{i + 1}</span>
                <span>
                  <b>{s.insight.short}</b>
                  <small>{s.step} · {s.status}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="cp-base cp-reveal cp-sec" id="cp-sec-base">
        <div className="cp-base-head">
          <div className="cp-base-head-l">
            <span className="cp-base-ic"><Icon name="spark" size={17} /></span>
            <div>
              <div className="cp-eyebrow" style={{ marginBottom: 3 }}>阶段一 · 建成底座</div>
              <h3 className="cp-base-t">AI 中台建成了哪些能力</h3>
            </div>
          </div>
          <span className="cp-status ok"><i />已上线</span>
        </div>
        <div className="cp-base-grid">
          {foundations.map((f) => (
            <div className="cp-base-item" key={f.t}>
              <span className="cp-base-item-ic"><Icon name={f.ic} size={15} /></span>
              <span>{f.t}</span>
            </div>
          ))}
        </div>
        <div className="cp-base-sup-head">
          <span className="cp-base-sup-line" />
          <span>这些能力如何支撑后续建设</span>
          <span className="cp-base-sup-line" />
        </div>
        <div className="cp-supports">
          {supports.map((s) => (
            <div className={`cp-support tone-${s.tone}`} key={s.stage}>
              <div className="cp-support-head">{s.stage}</div>
              <div className="cp-support-rows">
                {s.items.map(([k, v]) => (
                  <div className="cp-support-row" key={k}>
                    <b>{k}</b>
                    <span>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="cp-reveal cp-sec" id="cp-sec-plan">
        <div className="cp-sec-head">
          <div><div className="cp-eyebrow">在建与规划</div><h2 className="cp-h2">下一步建设内容</h2></div>
          <span className="cp-sec-note">具体功能与上线时间以中心正式发布为准</span>
        </div>
        <div className="cp-feature">
          <div className="cp-feature-main">
            <span className="cp-status mid-solid"><i />规划中 · 阶段三</span>
            <h3>XixiBuddy · 校园 AI 门户</h3>
            <p>校内的 WorkBuddy：会自己干活的校园 AI 工作台。以校本大模型为底座，把本地文件处理、办公文档生成、数据分析、连接器与多智能体协作装进一个桌面窗口，一个窗口什么问题都能问、什么活都能干。</p>
            <div className="cp-chip-row">
              <span>校内 WorkBuddy</span><span>本地文件操作</span><span>文档 · 表格 · PPT</span><span>连接器 MCP</span><span>多智能体并行</span><span>数据不出校</span>
            </div>
          </div>
          <div className="cp-feature-vis">
            <div className="cp-window">
              <div className="cp-window-bar">
                <span className="cp-window-dots"><i /><i /><i /></span>
                <span>XixiBuddy</span>
                <em>一个窗口</em>
              </div>
              <div className="cp-window-hero" key={curDemo.k}><b>{curDemo.q}</b><small>{curDemo.s}</small></div>
              <div className="cp-window-grid" role="tablist" aria-label="XixiBuddy 使用场景">
                {demo.map((d, i) => (
                  <button
                    type="button"
                    key={d.k}
                    role="tab"
                    aria-selected={demoIdx === i}
                    className={demoIdx === i ? 'on' : ''}
                    onClick={() => setDemoIdx(i)}
                  >{d.k}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="cp-wb">
          <div className="cp-wb-head">
            <div>
              <div className="cp-eyebrow">XixiBuddy · 校内 WorkBuddy</div>
              <h3 className="cp-wb-t">会自己干活的校园 AI 工作台</h3>
            </div>
            <span className="cp-sec-note">对标 WorkBuddy 办公智能体能力，落地在校内与校本大模型</span>
          </div>
          <div className="cp-wb-grid">
            {wbCaps.map((w) => (
              <div className="cp-wb-item" key={w.t}>
                <span className="cp-wb-ic"><Icon name={w.ic} size={15} /></span>
                <div>
                  <b>{w.t}</b>
                  <p>{w.d}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="cp-wb-safe">
            <span className="cp-wb-safe-ic"><Icon name="shield" size={16} /></span>
            <div>
              <b>数据安全与隐私可控</b>
              <p>基于校本大模型与校内私有化部署，数据不出校；CAS 统一身份认证，按角色、学院与本人范围分级授权，敏感数据只读、操作全程留痕审计，从源头解决把工作交给 AI 的安全顾虑。</p>
            </div>
          </div>
        </div>
        <div className="cp-mods">
          {planned.map((m) => (
            <div className={`cp-mod ${m.tone}`} key={m.t}>
              <div className="cp-mod-top">
                <span className="cp-mod-ic"><Icon name={m.ic} size={19} /></span>
                <span className={`cp-status ${m.tag === '测试中' ? 'blue' : 'mid'}`}><i />{m.tag}</span>
              </div>
              <div className="cp-mod-title">{m.t}</div>
              <div className="cp-mod-stage">{m.stage}</div>
              <div className="cp-mod-desc">{m.d}</div>
              <div className="cp-mod-feats">
                {m.feats.map((f) => <span key={f}>{f}</span>)}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="cp-reveal cp-sec" id="cp-sec-lines">
        <div className="cp-sec-head">
          <div><div className="cp-eyebrow">应用主线</div><h2 className="cp-h2">教学 · 科研 · 管理 · 服务</h2></div>
          <span className="cp-sec-note">一个底座，四条主线并进</span>
        </div>
        <div className="cp-lines">
          {lines.map((x) => (
            <div className={`cp-line ${x.tone}`} key={x.t}>
              <span className="cp-line-ic"><Icon name={x.ic} size={19} /></span>
              <div className="cp-line-t">{x.t}</div>
              <div className="cp-line-d">{x.d}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="cp-landed cp-reveal cp-sec" id="cp-sec-landed">
        <div className="cp-landed-head">
          <div><div className="cp-eyebrow">已落地能力</div><h2 className="cp-h2">今天就能用的 AI 中台</h2></div>
          <span className="cp-status ok"><i />已上线 · 面向全校师生</span>
        </div>
        <div className="cp-landed-bar" role="tablist" aria-label="能力分类">
          {landedCats.map((c) => {
            const n = c.k === 'all' ? landed.length : landed.filter((m) => m.cat === c.k).length;
            return (
              <button
                type="button"
                key={c.k}
                role="tab"
                aria-selected={landFilter === c.k}
                className={`cp-landed-f${landFilter === c.k ? ' on' : ''}`}
                onClick={() => setLandFilter(c.k)}
              >{c.t}<em>{n}</em></button>
            );
          })}
        </div>
        <div className="cp-landed-grid">
          {shownLanded.map((m) => (
            <div className="cp-landed-item" key={m.t}>
              <span className="cp-landed-ic"><Icon name={m.ic} size={15} /></span>
              <div><b>{m.t}{m.tag && <span className="cp-landed-tag">{m.tag}</span>}</b><p>{m.d}</p></div>
            </div>
          ))}
        </div>
        <div className="cp-landed-note">
          <Icon name="info" size={14} />
          <span>模型服务目前只对部门业务开放，不对个人业务开放；下一阶段将逐步面向个人开放。</span>
        </div>
      </div>

      <div className="cp-compliance cp-reveal">
        <span className="cp-compliance-ic"><Icon name="shield" size={22} /></span>
        <div>
          <div className="cp-compliance-t">数据来源与合规</div>
          <div className="cp-compliance-d">数据来自学校数据中台（数仓储 / 考勤 / 请假 / 成绩 / 一卡通等），只读访问、按账号权限限定数据范围。洞察类分析仅为关注线索，不构成任何处理结论；涉及个人信息的业务分析须登录并具备对应角色。</div>
        </div>
      </div>
    </div>
  );
}

/* 关于 AI 中台（真实内容页） */
const AB_DEF = {
  title: '关于 AI 中台',
  subtitle: '无锡职业技术大学 · 信息化与数据服务中心 出品',
  intro: '锡职大 AI 中台是无锡职业技术大学面向全校师生建设的一体化人工智能应用平台。它以校园数据中台与智算算力为底座，统一接入学校统一身份认证（CAS），聚合智能体广场、AI 数据洞察、智能填报、知识库中心等能力，让 AI 成为教学、科研、管理与服务的新基础设施。平台面向师生开放，敏感数据按账号角色限定范围。',
  arch: '前端：React + Vite 单页应用，桌面 / 大屏自适应\n后端：Spring Boot 服务，统一 REST 接口与 SSE 流式对话\n算力：校园智算一体机 + 移动云大模型，内网优先\n认证：学校统一身份认证（CAS）单点登录',
  compliance: '数据来自学校数据中台，只读访问\n按账号角色限定数据范围（学院 / 全校）\n洞察类结果仅为关注线索，不作处理依据\n涉及个人信息须登录并具备对应权限',
  contact: '无锡职业技术大学 信息化与数据服务中心 · dcc@wxut.edu.cn —— 平台使用、账号权限与数据接入咨询，欢迎来信。',
};
function AboutPage() {
  const [ab, setAb] = useState(null);
  useEffect(() => {
    const keys = ['title', 'subtitle', 'intro', 'arch', 'compliance', 'contact'];
    Promise.all(keys.map((k) => getPublicConfig('about.' + k).then((d) => [k, (d && d.configValue) || '']).catch(() => [k, ''])))
      .then((pairs) => { const m = {}; pairs.forEach(([k, v]) => { m[k] = v; }); setAb(m); });
  }, []);
  const val = (k) => (ab && ab[k] && ab[k].trim()) ? ab[k] : AB_DEF[k];
  const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  return (
    <>
      <div className="v2-sec-head"><h2>{val('title')}</h2><p>{val('subtitle')}</p></div>
      <div className="v2-body" style={{ maxWidth: 900 }}>
        <div className="v2-card">
          <div style={{ fontSize: 14.5, fontWeight: 800, marginBottom: 8 }}>平台简介</div>
          <div style={{ fontSize: 13, color: 'var(--p-t2)', lineHeight: 1.9, whiteSpace: 'pre-wrap' }}>{val('intro')}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 14 }}>
          <div className="v2-card">
            <div style={{ fontSize: 14.5, fontWeight: 800, marginBottom: 8 }}>技术架构</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--p-t3)', lineHeight: 1.9 }}>
              {lines(val('arch')).map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          </div>
          <div className="v2-card">
            <div style={{ fontSize: 14.5, fontWeight: 800, marginBottom: 8 }}>数据来源与合规</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--p-t3)', lineHeight: 1.9 }}>
              {lines(val('compliance')).map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          </div>
        </div>
        <div className="v2-banner" style={{ marginTop: 16 }}>
          <div className="ic"><Icon name="phone" size={22} /></div>
          <div><div className="t">联系我们</div><div className="d">{val('contact')}</div></div>
        </div>
      </div>
    </>
  );
}

function GuestGate({ onLogin }) {
  const site = useSiteConfig();
  return (
    <div className="v2-guest-wrap">
      <div className="v2-guest-left">
        <img src="./v2-xixi.png" alt="锡锡 · 无锡职业技术大学 AI 形象" className="gg-mascot" />
        <div className="gg-slogan">让 AI 成为校园的新基础设施</div>
        <div className="gg-slogan-sub">学习答疑 · 制度查询 · 数据洞察，一个中台全部搞定</div>
      </div>
      <div className="v2-guest-right">
        <div className="gg-card">
          <div className="gg-brand">
            <img src={site.logo} alt="校徽" />
            <div><div className="gg-t1">锡职大 AI 中台</div><div className="gg-t2">WXUT AI CENTER</div></div>
          </div>
          <div className="gg-title">请登录后使用</div>
          <div className="gg-desc">平台功能与数据仅对校内师生开放，请使用学校统一身份认证登录。</div>
          <button className="v2-btn gg-btn" onClick={onLogin}>统一身份认证登录</button>
          <div className="gg-note">登录遇到问题？请联系信息化与数据服务中心 · dcc@wxut.edu.cn</div>
        </div>
      </div>
    </div>
  );
}

/** 企微移动视图提示层：桌面提示弹窗不在企微分支渲染，此处补可见反馈（未登录/无权限） */
function WecomPrompt({ prompt, onClose, onRelogin }) {
  const isLogin = prompt.kind === 'login';
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(16,24,40,.45)', zIndex: 80,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ width: '100%', maxWidth: 320, background: '#fff', borderRadius: 16, padding: '20px 18px', textAlign: 'center' }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: '#182234' }}>{isLogin ? '需要登录' : '暂无使用权限'}</div>
        <p style={{ fontSize: 13.5, color: '#4A5A6E', lineHeight: 1.7, margin: '10px 0 0' }}>
          {isLogin ? (prompt.msg || '请在企业微信工作台重新进入以完成登录') : (prompt.msg || '该智能体未对你的账号开放')}
        </p>
        <p style={{ fontSize: 12, color: '#7A8A9E', margin: '6px 0 0' }}>
          {isLogin ? '如已登录仍提示，请在企微工作台重新进入以完成免密登录' : '如需开通权限，请联系信息化与数据服务中心（dcc@wxut.edu.cn）'}
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <button style={{ flex: 1, height: 40, borderRadius: 10, border: '1px solid #E6ECF3', background: '#fff', color: '#4A5A6E', fontSize: 14 }} onClick={onClose}>继续浏览</button>
          {isLogin
            ? <button style={{ flex: 1, height: 40, borderRadius: 10, border: 'none', background: '#4A6CF7', color: '#fff', fontSize: 14 }} onClick={onRelogin}>重新登录</button>
            : <button style={{ flex: 1, height: 40, borderRadius: 10, border: 'none', background: '#4A6CF7', color: '#fff', fontSize: 14 }} onClick={onClose}>我知道了</button>}
        </div>
      </div>
    </div>
  );
}

function SimplePage({ kind, showDev = true }) {
  if (kind === 'guide') return <GuideHub showDev={showDev} />;
  if (kind === 'about') return <AboutPage />;
  return <CampusPage />;
}

/* ============ 企微 H5 移动视图 ============
 * 企微模式下 App 只渲染移动视图，桌面顶栏/页脚不外露。
 * MobilePlaza（广场）与 MobileChatPage（全页对话）各自 import 独立文件；对话内核复用 useAgentChat。*/

/* ============ 主应用 ============ */
export default function V2App() {
  const [page, setPage] = useState('plaza');
  const site = useSiteConfig();
  const [agents, setAgents] = useState([]);
  const [cats, setCats] = useState([]);
  const [plazaCatKey, setPlazaCatKey] = useState('');  // 首页分类 tab 路由化：#/plaza/{categoryKey}
  const [q, setQ] = useState('');
  const [chatAgent, setChatAgent] = useState(null);
  const [loadErr, setLoadErr] = useState(null);
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const siteCfg = useSiteConfig();
  const hideBuilding = siteCfg.hideBuilding !== false;
  const { user, loading, guest, casLogin, logout, requireLogin, hasPerm, dataScope } = useV2User();
  // 数据洞察工作台的数据范围门：账号须有「本院(college，且知学院名)」或「全校(all)」；
  // 否则进入任一分析工作台直接提示、不渲染任何面板（功能权限已在点击入口 onOpenWorkbench 判定）。
  const insightDataOk = !!user && (dataScope === 'all' || (dataScope === 'college' && !!user.collegeName));
  // 敏感操作引导弹窗：{msg, kind} kind='login'(未登录引导登录) | 'perm'(已登录但无权限，纯提示)
  const [prompt, setPrompt] = useState(null);
  const setLoginPrompt = (msg) => setPrompt({ msg, kind: 'login' });
  const setPermPrompt = (msg) => setPrompt({ msg, kind: 'perm' });
  const [showGuide, setShowGuide] = useState(false);   // 开发平台·操作指南（#/dev/guide）路由化
  const [workbench, setWorkbench] = useState(null);   // 数据洞察：当前工作台
  const [modelsRadar, setModelsRadar] = useState(false); // 模型服务·价格雷达子页（#/models/radar）
  const [teacherWizard, setTeacherWizard] = useState(false); // 教师工作台：智能填报向导
  const [teacherRec, setTeacherRec] = useState(null);  // 继续填报的记录 id
  const [teacherTpl, setTeacherTpl] = useState(null);  // 智能填报：地址栏 #/teacher/form/{模板id}/{步骤} 中的模板
  const [teacherStep, setTeacherStep] = useState(null); // 智能填报：地址栏中的当前步骤
  const [teacherRecords, setTeacherRecords] = useState(null); // 智能填报：我的填报记录页（#/teacher/form/{模板id}/records）
  const [insightTab, setInsightTab] = useState('overview'); // 数据洞察：总览/工作台 tab
  const [resolved, setResolved] = useState(undefined); // 前台功能注册表（undefined=加载中）：导航/守卫唯一来源
  // 智能体开发平台对无 dev.entry 的账号完全不可见：导航/首页横幅/页脚/指南入口隐藏，直链静默回首页
  const canDev = !!user && hasPerm('dev.entry') && (!resolved || resolved.byKey?.dev?.enabled !== false);
  // 能力广场一期仅平台管理员可见可用：角色 admin + cap.access + 功能未停用（游客/普通用户完全不可见）
  const canCap = !!user && user.role === 'admin' && hasPerm('cap.access') && (!resolved || resolved.byKey?.cap?.enabled !== false);
  // 首页横幅面向普通教师：teacher.form 为普通教师默认权限（校领导/学院管理员/管理员同样默认开通）
  const canTeacher = !!user && hasPerm('teacher.form') && (!resolved || resolved.byKey?.teacher?.enabled !== false);
  // 锡锡导员随数据范围可见：无权限的（他院/全校锡锡）不下发到广场与移动端；首页学院数仍按平台全量口径
  const visibleAgents = useMemo(() => visibleAgentsFor(agents, { user, scope: dataScope || 'college' }), [agents, user, dataScope]);
  const collegeTotal = useMemo(() => agents.filter((a) => a.categoryKey === 'college').length, [agents]);
  const pageRef = useRef(page); pageRef.current = page;
  const tokenRef = useRef(null); tokenRef.current = typeof localStorage !== 'undefined' ? localStorage.getItem('user_token') : null;

  /* ============ 企微 H5 模式：环境判定 / 总开关 / 免密登录 ============ */
  // 企微环境判定：UA 含 wxwork || URL ?wecom=1 || sessionStorage 记忆（Task 1 纯逻辑）
  const [wecomEnv, setWecomEnv] = useState(() => isWecomEnv({
    ua: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    search: typeof window !== 'undefined' ? window.location.search : '',
    stored: typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('v2-wecom') : '',
  }));
  // 企微模式总开关：sys_config `wecom.enabled`（缺失/读取失败一律视为开，保底可用）
  const [wecomEnabled, setWecomEnabled] = useState(true);
  // 首次以 ?wecom=1 进入 → 记忆到会话，后续同标签页内跳转持续判定为企微环境
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('wecom') === '1') {
      sessionStorage.setItem('v2-wecom', '1');
      setWecomEnv(true);
    }
  }, []);
  // 读取总开关：复用 getPublicConfig（解包后为 config 数据对象，取 configValue）；
  // 非 200 会被 publicRequest 拦截器 reject → 走 catch 视为开。关闭时企微内回退桌面视图。
  useEffect(() => {
    let alive = true;
    getPublicConfig('wecom.enabled')
      .then((d) => {
        const v = d && d.configValue;
        if (v === '0' || v === 'false') { if (alive) setWecomEnabled(false); }
      })
      .catch(() => { /* 读取失败视为开 */ });
    return () => { alive = false; };
  }, []);
  const wecomMode = wecomEnv && wecomEnabled;

  // 企微免密登录：URL 带 code（真）或 mockUser（调试）→ 调端点换 token 并 reload；
  // 失败（HTTP 非 200 或 body.code!==200，含 wecom_unmapped / wecom_no_code 等）一律静默降游客。
  useEffect(() => {
    if (!wecomMode) return;
    if (localStorage.getItem('user_token')) return;
    const sp = new URLSearchParams(window.location.search);
    const code = sp.get('code');
    const mockUser = sp.get('mockUser');
    const body = code ? { code } : (mockUser ? { mockUser } : null);
    if (!body) return;
    fetch(`${API_BASE}/auth/wecom-login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
      .then((r) => (r.ok ? r.json() : null))   // HTTP 400（wecom_unmapped）→ 直接当失败
      .then((j) => {
        if (j && j.code === 200 && j.data && j.data.token) {
          localStorage.setItem('user_token', j.data.token);
          window.location.reload();
        }
        // body.code=500（wecom_debug_denied / wecom_auth_failed 等）→ 不写 token，静默降游客
      })
      .catch(() => { /* 网络异常静默降游客 */ });
  }, [wecomMode]);

  // 企微 OAuth 授权跳转：appid 取 sys_config `wecom.corpid`；redirect_uri 回企微 H5 入口（/v2/）。
  // 未配置 corpid（本地/桌面调试）→ 静默不跳，留在页面显示登录提示。
  const startWecomAuth = useCallback(() => {
    getPublicConfig('wecom.corpid').then((d) => {
      const corpid = d && d.configValue;
      if (!corpid) return;
      sessionStorage.setItem('v2-wecom-autoauth', '1');   // 一次性标记：防重定向环
      const redirect = encodeURIComponent(window.location.origin + '/v2/');
      window.location.replace(
        `https://open.weixin.qq.com/connect/oauth2/authorize?appid=${corpid}` +
        `&redirect_uri=${redirect}&response_type=code&scope=snsapi_base&state=v2#wechat_redirect`
      );
    }).catch(() => { /* 配置读取失败：不跳 */ });
  }, []);

  // 未登录且无 code/mockUser → 自动走企微授权换 code（免密登录入口）。
  useEffect(() => {
    if (!wecomMode) return;
    if (localStorage.getItem('user_token')) return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('code') || sp.get('mockUser')) return;
    if (sessionStorage.getItem('v2-wecom-autoauth')) return;
    startWecomAuth();
  }, [wecomMode, startWecomAuth]);

  // 异步处理追踪：跨页面轮询"我可见库中处理中的文件"，完成/失败即弹提示（离开知识库也能收到）
  useEffect(() => {
    if (!user) return;
    let alive = true, timer = null;
    let tracked = new Map(); // fileId -> {kbId, name}
    const tick = async () => {
      try {
        const r = await fetch(`${API_BASE}/kb/processing`, { headers: tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : {} });
        const j = await r.json().catch(() => null);
        const items = (j && j.code === 200 && j.data) || [];
        const nowIds = new Set(items.map((x) => x.fileId));
        // 完成检测：上一轮在处理、这一轮消失 → 查最终状态弹提示
        for (const [fid, meta] of tracked) {
          if (nowIds.has(fid)) continue;
          try {
            const rf = await fetch(`${API_BASE}/kb/${meta.kbId}/files`, { headers: tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : {} });
            const jf = await rf.json().catch(() => null);
            const file = ((jf && jf.data) || []).find((x) => x.id === fid);
            if (file && file.status === 'done') {
              toast(`《${meta.name}》处理完成：${file.chunkCount ?? 0} 原文块 + ${file.qaCount ?? 0} 问答对，现在可检索`);
            } else if (file && file.status === 'failed') {
              toast(`《${meta.name}》处理失败：${file.errorMsg || '未知原因'}`);
            }
          } catch { /* 忽略单次查询失败 */ }
        }
        tracked = new Map(items.map((x) => [x.fileId, { kbId: x.kbId, name: x.name }]));
        if (alive) timer = setTimeout(tick, items.length ? 5000 : 10000);
      } catch {
        if (alive) timer = setTimeout(tick, 10000);
      }
    };
    timer = setTimeout(tick, 6000);
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [user, toast]);

  // 前台功能注册表（sys_config `v2.features`，公开可读）：导航与守卫的唯一来源。
  // 解析失败/空配置 → resolveFeatures(null) 回退代码默认（FEATURE_DEFAULTS）。
  useEffect(() => {
    let alive = true;
    getPublicConfig('v2.features')
      .then((d) => {
        let cfg = null;
        try { const a = JSON.parse(d?.configValue || 'null'); cfg = a && typeof a === 'object' ? a : null; } catch { cfg = null; }
        if (alive) setResolved(resolveFeatures(cfg));
      })
      .catch(() => { if (alive) setResolved(resolveFeatures(null)); });
    return () => { alive = false; };
  }, []);

  // 路由驱动对话页：#/chat/{id}（含直接刷新/分享链接进入）
  useEffect(() => {
    if (loading) return; // 用户态未就绪时不路由，避免误判权限
    const m = location.pathname.match(/^\/chat\/(\d+)/);
    if (m && !user && agents.length) {
      // 游客直接访问对话链接 → 引导登录（一次性提示，不重复弹）
      setLoginPrompt((prev) => prev || '使用智能体对话需要登录');
    }
    if (m) {
      const id = Number(m[1]);
      const found = visibleAgents.find((a) => a.id === id);
      if (found) setChatAgent(found);
      else if (agents.length) {
        const hidden = agents.find((a) => a.id === id);
        if (hidden) {
          // 无权限的锡锡不可见：直链静默回首页，不弹权限提示
          setChatAgent(null);
          navigate('/', { replace: true });
          return;
        }
        // 列表已加载但找不到（如直接刷 URL）→ 拉详情后再按可见性判定
        getAgentDetail(id)
          .then((d) => {
            if (canUseAgent(d, { user, scope: dataScope || 'college' })) setChatAgent(d);
            else { setChatAgent(null); navigate('/', { replace: true }); }
          })
          .catch(() => navigate('/', { replace: true }));
      }
      return;
    }
    setChatAgent(null);
    const segs = location.pathname.replace(/^\/+/, '').split('/');
    const p = segs[0] || 'plaza';
    // 首页分类 tab 路由化：#/plaza/{categoryKey}（收藏/刷新/前进后退可还原所选分类）
    if (p === 'plaza') setPlazaCatKey(segs[1] || '');
    // 开发平台·操作指南路由化（#/dev/guide）：可分享/前进后退；离开则关闭
    const wantDevGuide = p === 'dev' && segs[1] === 'guide';
    if (!wantDevGuide) setShowGuide(false);
    if (resolved === undefined) return; // 注册表未就绪 → 加载后再路由（避免误判回退首页）
    // 智能体开发平台无权限完全不可见：直链静默回首页，不弹权限提示
    if (p === 'dev' && !canDev) {
      setShowGuide(false);
      setPage('plaza');
      setWorkbench(null);
      setTeacherWizard(false);
      navigate('/', { replace: true });
      return;
    }
    // 插件广场仅管理员可见；操作指南（#/cap/guide）向所有已登录教师开放（个人令牌自助接入）
    const capGuidePath = p === 'cap' && segs[1] === 'guide' && !!user;
    if (p === 'cap' && !canCap && !capGuidePath) {
      setPage('plaza');
      setWorkbench(null);
      setTeacherWizard(false);
      navigate('/', { replace: true });
      return;
    }
    if (capGuidePath && !canCap) {
      setPage('cap');
      setWorkbench(null);
      setTeacherWizard(false);
      setModelsRadar(false);
      return;
    }
    const ctx = { user, perms: (user && user.perms) || [], requireLogin, setLoginPrompt, setPermPrompt };
    // 数据洞察子工作台直链：游客停在频道首页；已登录先校验频道权限，再校验子工作台权限
    if (p === 'insight' && ['funding', 'safety', 'academic', 'mental', 'employment'].includes(segs[1])) {
      if (!user) { setPage('insight'); setInsightTab('overview'); return; }
      if (!gateCheck(resolved.byKey['insight'], ctx)) { setPage('plaza'); setWorkbench(null); return; }
      if (!gateCheck(resolved.byKey['insight.' + segs[1]], ctx)) { setPage('insight'); setInsightTab('overview'); return; }
      setPage('insight'); setWorkbench(segs[1]); return;
    }
    // 洞察频道内Tab路由化：#/insight = 洞察总览，#/insight/scenes = AI场景分析（工作台列表）
    if (p === 'insight') {
      if (!gateCheck(resolved.byKey['insight'], ctx)) { setPage('plaza'); setWorkbench(null); return; }
      setInsightTab(segs[1] === 'scenes' ? 'workbench' : 'overview');
      if (segs[1] === 'scenes') { setPage('insight'); return; } // 必须回到频道页，否则冷启动停在首页
    }
    // 页面/频道直链：统一走注册表 gate（游客放行浏览，登录后缺权限/未开放拦截）
    const f = featureByKey(resolved, p);
    if (f && !gateCheck(f, ctx)) { setPage('plaza'); setWorkbench(null); setTeacherWizard(false); return; }
    const allFormRecords = p === 'teacher' && segs[1] === 'form' && segs[2] === 'records';
    setTeacherWizard(p === 'teacher' && segs[1] === 'form' && !allFormRecords);
    setTeacherTpl(p === 'teacher' && segs[1] === 'form' && /^\d+$/.test(segs[2] || '') ? Number(segs[2]) : null);
    setTeacherStep(p === 'teacher' && segs[1] === 'form' && /^\d+$/.test(segs[3] || '') ? Number(segs[3]) : null);
    // 第四段=记录 id：#/teacher/form/{模板}/{步骤}/{记录}——刷新/分享直达恢复
    setTeacherRec(p === 'teacher' && segs[1] === 'form' && segs[4] ? Number(segs[4]) : null);
    // 填报记录页：#/teacher/form/records（全部） / #/teacher/form/{模板id}/records（单表）
    setTeacherRecords(allFormRecords ? 'all' : (p === 'teacher' && segs[1] === 'form' && segs[3] === 'records' && /^\d+$/.test(segs[2] || '') ? Number(segs[2]) : null));
    setModelsRadar(p === 'models' && segs[1] === 'radar');
    setWorkbench(null);
    if (wantDevGuide) { setPage('dev'); setShowGuide(true); return; }
    setPage(['plaza', 'cap', 'models', 'insight', 'teacher', 'dev', 'kb', 'myagents', 'campus', 'guide', 'about', 'dataset'].includes(p) ? p : 'plaza');
  }, [location.pathname, agents, visibleAgents, user, dataScope, navigate, resolved, loading, canDev, canCap]);

  // 路由切换后回到页面顶部（SPA 默认会保留滚动位置）；并禁用浏览器自动滚动恢复，避免前进/后退回到旧位置
  useEffect(() => { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  useEffect(() => {
    // 建设中智能体默认隐藏（plaza.hide_building 默认 on）：不请求 includeBuilding，服务端直接过滤；
    // 后台显式关闭隐藏时（hideBuilding=false）才带 includeBuilding=1 取建设中卡片（虚线卡片、排序沉底）。
    // includeDisabled=1：取全量（含已下架），列表渲染时再过滤掉已下架；数量统计走 public-stats 的 online 口径。
    // 带登录 token：服务端按当前用户过滤「仅本学院开放」的智能体；登录态变化后重新拉取
    const tk = localStorage.getItem('user_token') || localStorage.getItem('admin_token');
    const qs = `size=300&includeDisabled=1${hideBuilding ? '' : '&includeBuilding=1'}`;
    fetch(`${API_BASE}/agents?${qs}`, { headers: tk ? { Authorization: 'Bearer ' + tk } : {} })
      .then((r) => r.json())
      .then((j) => setAgents(j.data?.records || [])).catch((e) => setLoadErr(e.message));
    fetch(`${API_BASE}/categories`).then((r) => r.json())
      .then((j) => setCats((j.data || []).filter((c) => c.status === 1))).catch(() => {});
  }, [user && user.id, hideBuilding]);

  const nav = useCallback((p) => {
    setChatAgent(null);
    setPage(p);
    navigate(p === 'plaza' ? '/' : `/${p}`, { replace: true });
    window.scrollTo(0, 0);
  }, [navigate]);

  // 首页分类 tab：label ↔ categoryKey 互转 + 地址栏同步
  const plazaCatLabel = plazaCatKey ? (((cats.find((c) => c.categoryKey === plazaCatKey) || {}).label) || '全部') : '全部';
  const onPlazaCat = useCallback((label) => {
    const key = label === '全部' ? '' : (((cats.find((c) => c.label === label) || {}).categoryKey) || '');
    setPlazaCatKey(key);
    navigate(key ? `/plaza/${key}` : '/plaza');
  }, [cats, navigate]);

  // V1 同款智能体唤起：externalUrl 外跳(带 sys.user_id)/college-query 进 V2 流式对话/其余进 V2 对话
  const launch = useCallback((a) => {
    if (!a) return;
    // 功能注册表门（chat.gate='login'）：游客使用智能体 → 引导登录（配置未就绪时保持原登录预检）
    const gateCtx = { user, perms: (user && user.perms) || [], requireLogin, setLoginPrompt, setPermPrompt };
    if (resolved !== undefined) {
      if (!gateCheck(featureByKey(resolved, 'chat'), gateCtx)) return;
    } else if (!requireLogin()) { setLoginPrompt('使用智能体对话需要登录'); return; }
    // RBAC 数据范围预检（后端为最终防线）：锡锡随数据范围——scope=all（含学院=全校）放行全部；
    // college 范围锁本院
    if (a.collegeId != null && user && dataScope !== 'all') {
      if (a.collegeId !== user.collegeId) {
        setPermPrompt(`该智能体面向${a.collegeName || '其他学院'}老师开放`); return;
      }
    }
    launchAgentV2(navigate, a.id, user, (detail) => {
      navigate(`/chat/${a.id}`);
    });
  }, [navigate, user, requireLogin, dataScope, resolved]);

  // 页面/频道守卫：统一走功能注册表 gateCheck（游客放行浏览，登录后按 gate/权限拦截）
  const guardNav = useCallback((p) => {
    if (p === 'dev' && !canDev) return; // 无 dev.entry 不可见
    if (p === 'cap' && !canCap) return; // 能力广场仅管理员可见
    if (resolved !== undefined) {
      const ctx = { user, perms: (user && user.perms) || [], requireLogin, setLoginPrompt, setPermPrompt };
      if (!gateCheck(featureByKey(resolved, p), ctx)) return;
    }
    nav(p);
  }, [nav, resolved, user, requireLogin, canDev, canCap]);

  // 进入智能体开发平台：dev.entry 门禁 + 中台 SSO 入口签票 → 91 Dify 免密登录
  const enterDevPlatform = useCallback(() => {
    if (!canDev) return;
    window.open(`${API_BASE}/sso/entry?app=dify`, '_blank');
  }, [canDev]);

  // 打开智能填报向导（可带记录 id 继续填报）
  const openWizard = useCallback((recId) => {
    setTeacherRec(recId || null);
    // 带 rec 段：路由解析还原 teacherRec（不带会被置 null 而落到选模板页）；
    // 真实模板/步骤由 FormWizard 记录恢复 effect 写入完整 URL
    navigate(recId ? '/teacher/form/0/4/' + recId : '/teacher/form');
    window.scrollTo(0, 0);
  }, [navigate]);

  // 教师工作台首页直接点某张表 → 带模板直达第 2 步（确认信息 · 填素材）
  const beginFill = useCallback((tplId) => {
    setTeacherRec(null);
    navigate('/teacher/form/' + (tplId || 0) + '/2');
    window.scrollTo(0, 0);
  }, [navigate]);

  // 教师大厅·办事路由：#/teacher/office?q=...（新搜索，独立结果页）、#/teacher/office/{id}（历史回看）、#/teacher/office/records（我的咨询记录）
  const segsOff = location.pathname.replace(/^\/+/, '').split('/');
  const teacherOffice = (segsOff[0] === 'teacher' && segsOff[1] === 'office')
    ? {
      id: /^\d+$/.test(segsOff[2] || '') ? Number(segsOff[2]) : null,
      q: new URLSearchParams(location.search).get('q') || '',
      records: segsOff[2] === 'records',
    }
    : null;
  // 企微模式分派：只渲染移动视图（不渲染桌面顶栏/页脚）。须先于 chatAgent 分支，
  // 否则 chatAgent 会命中桌面对话页，移动全页对话永不生效。
  // MobilePlaza（广场）/ MobileChatPage（全页对话，与桌面共用 useAgentChat 内核）均为真实实现。
  if (wecomMode) return (
    <>
      {chatAgent
        ? <MobileChatPage agent={chatAgent} user={user} onNeedLogin={setLoginPrompt}
                          onBack={() => { setChatAgent(null); navigate('/', { replace: true }); window.scrollTo(0, 0); }} />
        : <MobilePlaza agents={visibleAgents} cats={cats} onChat={launch} onNeedLogin={setLoginPrompt} user={user} />}
      {/* 企微移动视图可见反馈：未登录/无权限被拦时给出提示（桌面弹窗不在本分支渲染） */}
      {prompt && <WecomPrompt prompt={prompt} onClose={() => setPrompt(null)}
                              onRelogin={() => { sessionStorage.removeItem('v2-wecom-autoauth'); startWecomAuth(); }} />}
    </>
  );

  // 游客零可见：未登录时前台不展示任何功能与数据，仅显示登录引导（数据范围=无）
  if (!user) return (
    <>
      <TopNav page={page} onNav={nav} user={user} guest={guest} onLogin={casLogin} onLogout={logout} perms={undefined} resolved={undefined} />
      <GuestGate onLogin={casLogin} />
    </>
  );

  // 路由进入对话页：chatAgent 由路由驱动
  if (chatAgent) return (
    <>
      <TopNav page="plaza" onNav={nav} user={user} guest={guest} onLogin={casLogin} onLogout={logout} perms={user?.perms} resolved={resolved} />
      <ChatPage agent={chatAgent} onExit={() => nav('plaza')} onNeedLogin={setLoginPrompt} user={user} />
    </>
  );

  return (
    <>
      <TopNav page={page} onNav={guardNav} user={user} guest={guest} onLogin={casLogin} onLogout={logout} perms={user?.perms} resolved={resolved} />
      {loadErr && <div className="v2-body"><div className="v2-empty">实时数据加载失败：{loadErr}</div></div>}
      {page === 'plaza' && (agents.length === 0 && !loadErr
        ? <div className="v2-body" style={{ paddingTop: 120 }}><XixiLoading text="锡锡正在为您准备广场…" /></div>
        : <Plaza agents={visibleAgents} cats={cats} q={q} setQ={setQ} onChat={launch} onNav={guardNav} toast={toast} cat={plazaCatLabel} onCat={onPlazaCat} showTeacher={canTeacher} collegeTotal={collegeTotal} />)}
      {page === 'models' && (modelsRadar
        ? <ModelRadar onBack={() => nav('models')} />
        : <Models toast={toast} onRadar={() => navigate('/models/radar')} />)}
      {page === 'insight' && !workbench && (
        <InsightHome resolved={resolved} tab={insightTab} setTab={(t) => { setInsightTab(t); navigate(t === 'workbench' ? '/insight/scenes' : '/insight', { replace: true }); }} perms={user ? (user.perms || []) : []} onOpenWorkbench={(w) => {
          const ch = featureByKey(resolved, 'insight.' + w.key);
          if (ch && ch.enabled === false) { toast('该分析应用暂未开放'); return; }
          if (!requireLogin()) { setLoginPrompt(w.title + '需要登录后使用'); return; }
          if (!hasPerm('insight.' + w.key)) { setPermPrompt('该分析工作台未对您的账号开放'); return; }
          if (w.status === 'building') { toast('该分析应用建设中，敬请期待'); return; }
          setWorkbench(w.key);
          navigate('/insight/' + w.key);
        }} />
      )}
      {page === 'insight' && workbench && !insightDataOk && (
        <NoDataScope loggedIn={!!user} onLogin={casLogin} onBack={() => { setWorkbench(null); navigate('/insight'); }} />
      )}
      {page === 'insight' && workbench === 'funding' && insightDataOk && (
        <FundingWorkbench toast={toast} user={user} canExport={hasPerm('insight.export')} dataScope={dataScope} onBack={() => { setWorkbench(null); navigate('/insight'); }} />
      )}
      {page === 'insight' && workbench === 'employment' && insightDataOk && (
        <EmploymentWorkbench toast={toast} user={user} dataScope={dataScope} onBack={() => { setWorkbench(null); navigate('/insight'); }} />
      )}
      {page === 'insight' && ['safety', 'academic', 'mental'].includes(workbench) && insightDataOk && (
        <SceneWorkbench sceneKey={workbench} toast={toast} user={user} canExport={hasPerm('insight.export')} dataScope={dataScope} onBack={() => { setWorkbench(null); navigate('/insight'); }} />
      )}
      {page === 'dev' && canDev && (showGuide
        ? <DevGuide onClose={() => { navigate('/dev'); window.scrollTo(0, 0); }} toast={toast} />
        : <Dev toast={toast} onEnter={enterDevPlatform} onGuide={() => { navigate('/dev/guide'); window.scrollTo(0, 0); }} />)}
      {page === 'teacher' && (
        <V2Teacher user={user} requireLogin={requireLogin} toast={toast}
          resolved={resolved}
          wizard={teacherWizard}
          openRecordId={teacherRec}
          initialTplId={teacherTpl}
          initialStep={teacherStep}
          recordsTplId={teacherRecords}
          office={teacherOffice}
          openWizard={openWizard}
          onStartFill={beginFill}
          onExitWizard={() => { setTeacherWizard(false); setTeacherRec(null); navigate('/teacher'); }}
          onNav={nav} />
      )}
      {['campus', 'guide', 'about'].includes(page) && <SimplePage kind={page} showDev={canDev} />}
      {page === 'cap' && (canCap || !!user) && <V2Capability toast={toast} admin={canCap} />}
      {page === 'kb' && <V2Knowledge user={user} requireLogin={requireLogin} toast={toast} />}
      {page === 'myagents' && <V2MyAgents user={user} toast={toast} />}
      {page === 'dataset' && <DataWorkshop toast={toast} user={user} resolved={resolved} onNeedLogin={setLoginPrompt} />}
      <Footer onNav={guardNav} toast={toast} resolved={resolved} user={user} showDev={canDev}
        onDevGuide={() => { navigate('/dev/guide'); window.scrollTo(0, 0); }} />

      {prompt && (
        <div className="v2-modal-mask" onMouseDown={(e) => { if (e.target === e.currentTarget) setPrompt(null); }}>
          <div className="v2-modal" style={{ width: 400 }}>
            <div className="v2-md-head"><div className="t">{prompt.kind === 'perm' ? '暂无使用权限' : '需要登录'}</div><button className="v2-md-close" onClick={() => setPrompt(null)}>✕</button></div>
            <div className="v2-md-body" style={{ paddingBottom: 8 }}>
              <div style={{ textAlign: 'center', padding: '14px 0 6px' }}>
                <img src={site.logo} alt="" style={{ width: 52, height: 52, objectFit: 'contain' }} />
              </div>
              <p style={{ textAlign: 'center', fontSize: 14, color: 'var(--aink)', fontWeight: 600, margin: '8px 0 4px' }}>{prompt.msg}</p>
              {prompt.kind === 'login' && (
                <p style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--p-t3)', margin: 0 }}>使用学校统一身份认证登录后即可继续<br />（游客可以浏览广场与模型服务）</p>
              )}
              {prompt.kind === 'login' && (
                <p style={{ textAlign: 'center', fontSize: 12, margin: '10px 0 0' }}>
                  <a style={{ color: 'var(--el-primary)', cursor: 'pointer' }}
                    onClick={() => window.open((location.pathname.indexOf('/agent-plaza/') === 0 ? '/agent-plaza/v2/' : '/v2/') + 'mock-login.html', '_blank')}>
                    没有统一身份认证账号？用账号密码登录
                  </a>
                </p>
              )}
              {prompt.kind === 'perm' && (
                <p style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--p-t3)', margin: 0 }}>如需开通权限，请联系信息化与数据服务中心（dcc@wxut.edu.cn）</p>
              )}
            </div>
            <div className="v2-md-foot" style={{ justifyContent: 'center', gap: 10 }}>
              <button className="v2-btn ghost" onClick={() => setPrompt(null)}>继续浏览</button>
              {prompt.kind === 'login'
                ? <button className="v2-btn" onClick={() => { setPrompt(null); casLogin(); }}>统一身份认证登录</button>
                : <button className="v2-btn" onClick={() => setPrompt(null)}>我知道了</button>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
