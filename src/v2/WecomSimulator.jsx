import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, Select } from './ui.jsx';
import { useSiteConfig } from './V2App.jsx';
import { getPublicConfig } from '../api/config';
import { resolveFeatures } from './featureConfig.js';
import { visibleNavKeys } from './simulator.js';

// 与 V2App/V2Admin 同源相对路径策略
const API_BASE = import.meta.env.PROD ? '/agent-plaza/api/v1' : '/api/v1';
const ROLE_LABELS = { admin: '平台管理员', leader: '校领导', college_admin: '学院管理员', user: '普通用户' };
const SCOPE_LABELS = { all: '全校数据', college: '本院数据', none: '无数据范围' };

// 设备型号预设（name + 逻辑尺寸 w×h，即屏幕可视区，不含手机壳 12px 边距）
const DEVICES = [
  { id: 'se', name: 'iPhone SE', w: 375, h: 667 },
  { id: 'iphone12', name: 'iPhone 12/13', w: 390, h: 844 },
  { id: 'iphone15', name: 'iPhone 15 Pro', w: 393, h: 852 },
  { id: 'iphone15pm', name: 'iPhone 15 Pro Max · 16 Plus', w: 430, h: 932 },
  { id: 'iphone16p', name: 'iPhone 16 Pro', w: 402, h: 874 },
  { id: 'iphone14pm', name: 'iPhone 14 Pro Max', w: 430, h: 932 },
  { id: 'pixel8', name: 'Pixel 8 / 8 Pro', w: 412, h: 915 },
  { id: 's24', name: 'Galaxy S24', w: 360, h: 780 },
  { id: 's20u', name: 'Galaxy S20 Ultra', w: 412, h: 915 },
  { id: 'ipadmini', name: 'iPad mini', w: 768, h: 1024 },
  { id: 'ipad10', name: 'iPad (10th)', w: 820, h: 1180 },
  { id: 'ipadpro11', name: 'iPad Pro 11"', w: 834, h: 1194 },
  { id: 'ipadair', name: 'iPad Air (M2)', w: 820, h: 1180 },
  { id: 'tabs9', name: 'Galaxy Tab S9', w: 800, h: 1280 },
  { id: 'matepad', name: '华为 MatePad 11', w: 800, h: 1280 },
  { id: 'custom', name: '自定义', w: 390, h: 844 },
];
const W_MIN = 280, W_MAX = 1200, H_MIN = 400, H_MAX = 1400; // 自定义尺寸上下限(px)
const SHELL = 12; // 手机壳单边边距(px)
const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

// V2 鉴权铁律：命中鉴权接口的 fetch 必须带 Authorization: Bearer <admin_token||user_token>
function authHeaders() {
  let t = '';
  try { t = localStorage.getItem('admin_token') || localStorage.getItem('user_token') || ''; } catch { t = ''; }
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/**
 * 企微仿真：模拟「某个用户从企业微信点开 AI 中台」所看到的**真实 H5 页面**。
 * 选择用户 → 后台为其实时签发一枚登录 token（等价企微免密登录成功）→ 注入本标签页 user_token
 * → 手机框内同源 iframe 加载真实 H5（/v2/?wecom=1&emb=1）。所见即真人在企微中所见，且可点击真实使用。
 * 关闭/切换用户时还原原 user_token，不留副作用。
 */
export default function WecomSimulator({ toast }) {
  const site = useSiteConfig();
  const [users, setUsers] = useState([]);
  const [uid, setUid] = useState('');
  const [q, setQ] = useState('');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [resolved, setResolved] = useState(undefined);
  const [iframeOn, setIframeOn] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const [simUser, setSimUser] = useState(null);
  const prevTokenRef = useRef(undefined); // 首次注入前的原始 user_token（还原用）
  // —— 设备型号 + 自定义尺寸（Chrome DevTools device toolbar 风格）——
  const [devId, setDevId] = useState('iphone12');
  const [cw, setCw] = useState(390);
  const [ch, setCh] = useState(844);
  const [vh, setVh] = useState(() => (typeof window !== 'undefined' ? window.innerHeight : 900));
  const [zoom, setZoom] = useState(null); // null=按视口自适应；数字=手动缩放比例

  // 监听窗口尺寸变化，实时重算缩放
  useEffect(() => {
    const onResize = () => setVh(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 离开仿真页 → 还原原始 user_token（避免把管理后台所在标签页"登录成"被模拟用户）
  useEffect(() => () => {
    try {
      if (prevTokenRef.current === undefined) return;
      if (prevTokenRef.current == null) localStorage.removeItem('user_token');
      else localStorage.setItem('user_token', prevTokenRef.current);
    } catch { /* 忽略 */ }
  }, []);

  // 用户列表（管理员接口，带 token）
  useEffect(() => {
    fetch(`${API_BASE}/users?size=200`, { headers: authHeaders() })
      .then((r) => r.json())
      .then((j) => setUsers((j && j.data && j.data.records) || []))
      .catch((e) => toast && toast('用户列表加载失败：' + e.message));
  }, [toast]);

  // 功能注册表（sys_config v2.features，公开可读）→ 与前台同源的可见导航
  useEffect(() => {
    let alive = true;
    getPublicConfig('v2.features')
      .then((d) => {
        let cfg = null;
        try { const a = JSON.parse((d && d.configValue) || 'null'); cfg = a && typeof a === 'object' ? a : null; } catch { cfg = null; }
        if (alive) setResolved(resolveFeatures(cfg));
      })
      .catch(() => { if (alive) setResolved(resolveFeatures(null)); });
    return () => { alive = false; };
  }, []);

  // 切换用户 → ① 拉预览（左侧摘要）② 实时签发该用户 token 并以真实 H5 渲染手机框
  useEffect(() => {
    if (!uid) { setPreview(null); setIframeOn(false); setSimUser(null); return undefined; }
    let alive = true;
    setLoading(true); setPreview(null); setIframeOn(false);
    fetch(`${API_BASE}/admin/preview?userId=${encodeURIComponent(uid)}`, { headers: authHeaders() })
      .then((r) => r.json())
      .then((j) => { if (alive && j && j.code === 200) setPreview(j.data); })
      .catch(() => { /* 摘要失败不阻塞 H5 预览 */ });
    fetch(`${API_BASE}/admin/simulate-login`, {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: Number(uid) }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        if (!j || j.code !== 200 || !j.data || !j.data.token) throw new Error((j && j.message) || '签发登录凭证失败');
        if (prevTokenRef.current === undefined) {
          try { prevTokenRef.current = localStorage.getItem('user_token'); } catch { prevTokenRef.current = null; }
        }
        try { localStorage.setItem('user_token', j.data.token); } catch { /* 忽略 */ }
        setSimUser(j.data);
        setFrameKey((k) => k + 1);
        setIframeOn(true);
      })
      .catch((e) => { if (alive) toast && toast('模拟登录失败：' + e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [uid, toast]);

  const filteredUsers = useMemo(() => {
    const kw = q.trim();
    if (!kw) return users;
    return users.filter((u) => ((u.username || '') + (u.nickname || '')).includes(kw));
  }, [users, q]);

  const navKeys = useMemo(
    () => (preview && resolved !== undefined ? visibleNavKeys(resolved, { user: preview.user, perms: preview.perms }) : []),
    [preview, resolved],
  );

  // 设备尺寸 → 手机壳外框（屏幕 w×h + 单边 12px 壳边距）
  const dev = DEVICES.find((d) => d.id === devId) || DEVICES[1];
  const isCustom = devId === 'custom';
  const w = isCustom ? clampN(cw, W_MIN, W_MAX) : dev.w;
  const h = isCustom ? clampN(ch, H_MIN, H_MAX) : dev.h;
  const frameW = w + SHELL * 2;
  const frameH = h + SHELL * 2;
  // 高度自适应：可用高 ≈ 视口高 - 顶栏/工具条/内边距；autoK 只缩小不放大，保证整屏放得下且尽量大
  const availH = Math.max(240, vh - 170);
  const autoK = Math.min(1, availH / frameH);
  const k = zoom != null ? zoom : autoK; // 手动缩放优先；否则自适应
  const stepZoom = (d) => setZoom((z) => clampN(Math.round(((z != null ? z : autoK) + d * 0.1) * 100) / 100, 0.3, 2));
  const onW = (e) => { const n = parseInt(e.target.value, 10); if (Number.isFinite(n)) setCw(n); };
  const onH = (e) => { const n = parseInt(e.target.value, 10); if (Number.isFinite(n)) setCh(n); };
  const reload = () => setFrameKey((k2) => k2 + 1);
  const h5Url = typeof window !== 'undefined'
    ? `${window.location.origin}/v2/?wecom=1&emb=1&_sim=${frameKey}`
    : `/v2/?wecom=1&emb=1&_sim=${frameKey}`;

  return (
    <div className="v2sim-wrap">
      {/* 左：用户选择 + 摘要 */}
      <div className="v2-card v2sim-left">
        <div className="ct">选择用户</div>
        <div className="cs">选一个用户，右侧手机框即加载「他/她在企业微信里点开 AI 中台」看到的真实页面（模拟免密登录，可真实使用）</div>
        <input className="v2sim-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索工号 / 姓名" />
        <Select className="v2sim-select" value={uid} onChange={(v) => setUid(v)}
          options={[{ value: '', label: '— 请选择用户 —' }, ...filteredUsers.map((u) => ({ value: u.id, label: `${u.username} ${u.nickname || ''}（${ROLE_LABELS[u.role] || u.role || 'user'}${u.pending === 1 ? '，待分配' : ''}）` }))]} />

        {preview && (
          <div className="v2-scope-explain v2sim-summary">
            <div className="h"><Icon name="info" size={15} /> 该用户摘要</div>
            <div className="b">
              <div className="v2sim-kv"><span>角色</span><b>{ROLE_LABELS[preview.user.role] || preview.user.role}</b></div>
              <div className="v2sim-kv"><span>数据范围</span><b>{SCOPE_LABELS[preview.scope] || preview.scope}</b></div>
              <div className="v2sim-kv"><span>待分配</span><b>{preview.user.pending === 1 ? '是（仅制度建设可见）' : '否'}</b></div>
              <div className="v2sim-kv"><span>学院</span><b>{preview.user.collegeName || '—'}</b></div>
              <div className="v2sim-kv v2sim-kv-nav"><span>可见导航</span>
                <span className="v2sim-navs">{navKeys.length ? navKeys.map((k) => <span key={k} className="v2-tag blue">{k}</span>) : '—'}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 右：设备工具条 + 手机框（同源 iframe 载入真实企业微信 H5） */}
      <div className="v2sim-right">
        <div className="v2sim-toolbar">
          <Select className="v2sim-devsel" value={devId} onChange={(v) => { setDevId(v); setZoom(null); }}
            options={DEVICES.map((d) => ({ value: d.id, label: d.id === 'custom' ? d.name : `${d.name} · ${d.w}×${d.h}` }))} />
          {isCustom && (
            <span className="v2sim-dims">
              <input type="number" min={W_MIN} max={W_MAX} step="1" value={cw} onChange={onW}
                onBlur={() => setCw((v) => clampN(v, W_MIN, W_MAX))} title={`宽 ${W_MIN}–${W_MAX}px`} />
              <span>×</span>
              <input type="number" min={H_MIN} max={H_MAX} step="1" value={ch} onChange={onH}
                onBlur={() => setCh((v) => clampN(v, H_MIN, H_MAX))} title={`高 ${H_MIN}–${H_MAX}px`} />
              <span>px</span>
            </span>
          )}
          <span className="v2sim-size">{w} × {h}</span>
          <button type="button" className="v2sim-mini" onClick={reload} title="重新加载 H5" disabled={!iframeOn}>刷新</button>
          <div className="v2sim-zoomctl">
            <button type="button" className="v2-mini-btn" onClick={() => stepZoom(-1)} title="缩小" disabled={k <= 0.31}>−</button>
            <span className="v2sim-zoom-badge" onClick={() => setZoom(null)} title={zoom == null ? '当前按视口自适应缩放，点击无变化' : '点击恢复自适应'}>{zoom == null ? '自适应' : '手动'} {Math.round(k * 100)}%</span>
            <button type="button" className="v2-mini-btn" onClick={() => stepZoom(1)} title="放大" disabled={k >= 1.99}>＋</button>
          </div>
        </div>
        <div className="v2sim-stage">
          <div className="v2sim-zoom" style={{ transform: `scale(${k})`, transformOrigin: 'top center', height: frameH * k }}>
            <div className="v2sim-phone" style={{ width: frameW, height: frameH }}>
              <div className="v2sim-notch" />
              <div className="v2sim-screen">
                {!iframeOn ? (
                  <div className="v2sim-empty">
                    <Icon name="phone" size={40} />
                    <div>{loading ? '模拟登录中…' : '请在左侧选择用户，预览其在企业微信中所见页面'}</div>
                  </div>
                ) : (
                  <iframe
                    key={frameKey}
                    className="v2sim-frame"
                    src={h5Url}
                    title="企业微信 H5"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
        {iframeOn && simUser && (
          <div className="v2sim-hint">
            <Icon name="info" size={14} />
            <span>已模拟登录为 <b>{simUser.nickname || simUser.username}</b>（工号 {simUser.username}）· 该页面即真人在企业微信中所见，可直接点击使用；离开本页自动还原登录态</span>
          </div>
        )}
      </div>
    </div>
  );
}
