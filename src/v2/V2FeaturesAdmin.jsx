import React, { useState, useEffect } from 'react';
import { Modal, Switch, Select, useToast, confirmDialog, Icon } from './ui.jsx';
import { FEATURE_DEFAULTS } from './featureConfig.js';
import * as configApi from '../api/config';

/* 分组顺序（与注册表约定一致） */
const GROUPS = ['核心', '数据洞察', '教师', '工具', '内容', '开发者', '权限项'];
/* 进入门槛：guest 游客可见 / login 需登录 / perm 需权限 */
const GATES = [['guest', '游客可见'], ['login', '需登录'], ['perm', '需权限']];
/* 角色默认矩阵的列：普通用户 / 学院管理员 / 校领导 / 平台管理员（与后台用户管理角色口径一致） */
const ROLES = [['user', '普通用户'], ['college_admin', '学院管理员'], ['leader', '校领导'], ['admin', '平台管理员']];
const ROLE_LABEL = Object.fromEntries(ROLES);
/* 功能类型展示 */
const KIND_LABELS = { page: '页面', channel: '频道', route: '路由', external: '外链', perm: '权限项' };
/* 数据权限：角色 → 数据范围（none/college/all），由 sys_config rbac.data_scope 驱动，不写死代码 */
const SCOPE_DEFAULTS = { guest: 'none', user: 'college', college_admin: 'college', leader: 'all', admin: 'all' };
const SCOPE_ROLES = [['guest', '游客（未登录）'], ['user', '普通用户'], ['college_admin', '学院管理员'], ['leader', '校领导'], ['admin', '平台管理员']];
const SCOPE_OPTS = [['none', '无'], ['college', '本院'], ['all', '全校']];
/* 对话 token 每日配额（sys_config: llm.quota）：-1=不限；enabled=false 只记账不拦截 */
const QUOTA_DEFAULTS = { enabled: false, daily: { user: 50000, college_admin: 100000, leader: 200000, admin: -1 }, default: 50000 };

const clone = (o) => JSON.parse(JSON.stringify(o));
const navIndexOf = (nav, key) => (nav || []).findIndex((n) => n.key === key);
/* 子 tab ↔ 地址栏：#/admin/features（功能与门槛）/ features/role / features/scope */
const FEAT_TABS = ['feat', 'role', 'scope', 'quota'];
const featTabFromHash = () => {
  const rest = (window.location.hash.split('#/admin/features')[1] || '').split('?')[0].split('/').filter(Boolean)[0];
  return FEAT_TABS.includes(rest) ? rest : 'feat';
};

function FeaturesSkeleton() {
  return (
    <>
      <div className="v2-page-head"><div>
        <div className="v2-ph-title">前台功能管理</div>
        <div className="v2-ph-sub">加载中…</div>
      </div></div>
      <div className="v2-adm-sk">
        {Array.from({ length: 8 }).map((_, i) => (
          <div className="sk-row" key={i}>
            <div className="sk-cir" />
            <div className="sk-ln" style={{ width: `${28 + (i % 3) * 9}%` }} />
            <div className="sk-chip" style={{ width: 70, marginLeft: 'auto' }} />
            <div className="sk-chip" style={{ width: 52 }} />
            <div className="sk-chip" style={{ width: 52 }} />
          </div>
        ))}
      </div>
    </>
  );
}

/* ================= 后台页：前台功能管理 ================= */
export default function FeaturesAdmin({ toast: toastProp }) {
  const ctxToast = useToast();
  const toast = toastProp || ctxToast;
  const [cfg, setCfg] = useState(null);
  const [scopeCfg, setScopeCfg] = useState(null);
  const [quotaCfg, setQuotaCfg] = useState(null);
  const [tab, setTab] = useState(featTabFromHash);
  const [saving, setSaving] = useState(false);
  const [linkEdit, setLinkEdit] = useState(null); // 自定义外链新增/编辑弹窗

  const load = () => {
    configApi.getConfig('v2.features')
      .then((d) => {
        let v = null;
        try { v = JSON.parse(d?.configValue || 'null'); } catch { /* 解析失败走默认 */ }
        // 兜底：注册表为空/非法 → 深拷贝 FEATURE_DEFAULTS
        setCfg(v && Array.isArray(v.features) && v.features.length ? v : clone(FEATURE_DEFAULTS));
      })
      .catch(() => setCfg(clone(FEATURE_DEFAULTS)));
    configApi.getConfig('rbac.data_scope')
      .then((d) => {
        let v = null;
        try { v = JSON.parse(d?.configValue || 'null'); } catch { /* 走默认 */ }
        setScopeCfg(v && typeof v === 'object' ? { ...SCOPE_DEFAULTS, ...v } : { ...SCOPE_DEFAULTS });
      })
      .catch(() => setScopeCfg({ ...SCOPE_DEFAULTS }));
    configApi.getConfig('llm.quota')
      .then((d) => {
        let v = null;
        try { v = JSON.parse(d?.configValue || 'null'); } catch { /* 走默认 */ }
        setQuotaCfg(v && typeof v === 'object'
          ? { ...clone(QUOTA_DEFAULTS), ...v, daily: { ...QUOTA_DEFAULTS.daily, ...(v.daily || {}) } }
          : clone(QUOTA_DEFAULTS));
      })
      .catch(() => setQuotaCfg(clone(QUOTA_DEFAULTS)));
  };
  useEffect(() => { load(); }, []);
  /* 地址栏 → tab（浏览器前进/后退/手输），以及切换 tab 时把地址栏同步过去 */
  useEffect(() => {
    const onHash = () => { if ((window.location.hash || '').includes('#/admin/features')) setTab(featTabFromHash()); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const goTab = (t) => {
    setTab(t);
    const h = '#/admin/features' + (t === 'feat' ? '' : '/' + t);
    if (window.location.hash !== h) window.location.hash = h;
  };

  if (!cfg || !scopeCfg || !quotaCfg) return <FeaturesSkeleton />;

  /* 写入 feature / 子功能（childKey 为空即顶层功能） */
  const patchFeat = (key, kv, childKey) => setCfg((c) => ({
    ...c,
    features: c.features.map((f) => {
      if (childKey) {
        return f.key === key
          ? { ...f, children: (f.children || []).map((ch) => (ch.key === childKey ? { ...ch, ...kv } : ch)) }
          : f;
      }
      return f.key === key ? { ...f, ...kv } : f;
    })
  }));
  /* 写入 nav 项（顶栏顺序 / 显隐 / NEW / 名称） */
  const patchNav = (key, kv) => setCfg((c) => ({ ...c, nav: (c.nav || []).map((n) => (n.key === key ? { ...n, ...kv } : n)) }));

  const save = async () => {
    setSaving(true);
    try {
      await configApi.updateConfig('v2.features', JSON.stringify(cfg));
      await configApi.updateConfig('rbac.data_scope', JSON.stringify(scopeCfg));
      const quotaOut = { ...quotaCfg, daily: {} };
      for (const [r] of ROLES) {
        const v = quotaCfg.daily[r];
        quotaOut.daily[r] = typeof v === 'number' && !Number.isNaN(v) ? v : QUOTA_DEFAULTS.daily[r];
      }
      await configApi.updateConfig('llm.quota', JSON.stringify(quotaOut));
      toast('已保存，前台刷新后生效');
      load();
    } catch (e) { toast('保存失败：' + e.message); }
    setSaving(false);
  };

  /* 恢复默认：丢弃当前（未保存）编辑，回到 FEATURE_DEFAULTS；需再点保存才落库 */
  const reset = async () => {
    const ok = await confirmDialog({
      title: '恢复默认配置',
      text: '确认恢复为注册表默认？当前未保存的修改将全部丢失（恢复后需点击「保存配置」才会写入平台）。',
      okText: '恢复默认', danger: true,
    });
    if (!ok) return;
    setCfg(clone(FEATURE_DEFAULTS));
    toast('已恢复默认，点击「保存配置」写入');
  };

  /* 添加自定义外链 → 追加到 nav（external + href），前台顶栏可点开 */
  const addCustomLink = () => setLinkEdit({ key: null, label: '新链接', href: 'https://', isNew: false, hidden: false });
  const saveCustomLink = (link) => {
    setCfg((c) => {
      const nav = (c.nav || []).slice();
      const i = navIndexOf(nav, link.key);
      const item = { key: link.key || 'c' + Date.now().toString(36), label: link.label || '新链接', href: link.href || '', external: true, isNew: !!link.isNew, hidden: !!link.hidden };
      if (i >= 0) nav[i] = { ...nav[i], ...item }; else nav.push(item);
      return { ...c, nav };
    });
    setLinkEdit(null);
    toast('已添加自定义外链，保存配置后生效');
  };

  return (
    <>
      <div className="v2-page-head">
        <div>
          <div className="v2-ph-title">前台功能管理</div>
          <div className="v2-ph-sub">前台功能的启用 / 顶栏显隐 / 进入门槛 / 角色默认（sys_config: v2.features）</div>
        </div>
      </div>
      <div className="v2-tabs" style={{ marginBottom: 16 }}>
        <div className={'v2-tab' + (tab === 'feat' ? ' on' : '')} onClick={() => goTab('feat')}>功能与门槛</div>
        <div className={'v2-tab' + (tab === 'role' ? ' on' : '')} onClick={() => goTab('role')}>角色默认</div>
        <div className={'v2-tab' + (tab === 'scope' ? ' on' : '')} onClick={() => goTab('scope')}>数据权限</div>
        <div className={'v2-tab' + (tab === 'quota' ? ' on' : '')} onClick={() => goTab('quota')}>对话配额</div>
      </div>

      {tab === 'feat'
        ? <FeatTable cfg={cfg} patchFeat={patchFeat} patchNav={patchNav} setCfg={setCfg} toast={toast} onEditLink={setLinkEdit} />
        : tab === 'role'
          ? <RoleMatrix cfg={cfg} setCfg={setCfg} toast={toast} />
          : tab === 'quota'
            ? <QuotaTab quotaCfg={quotaCfg} setQuotaCfg={setQuotaCfg} />
            : <ScopeTab scopeCfg={scopeCfg} setScopeCfg={setScopeCfg} />}

      <div className="feat-savebar">
        <button className="v2-btn" disabled={saving} onClick={save}>{saving ? '保存中…' : '保存配置'}</button>
        <button className="v2-btn ghost" onClick={reset}>恢复默认</button>
        <button className="v2-btn ghost" onClick={addCustomLink}>＋ 添加自定义外链</button>
        <span className="fs-hint">改动需点「保存配置」后才写入平台</span>
      </div>

      {linkEdit && <CustomLinkModal link={linkEdit} onClose={() => setLinkEdit(null)} onSave={saveCustomLink} />}
    </>
  );
}

/* ================= Tab1：功能与门槛 ================= */
function FeatTable({ cfg, patchFeat, patchNav, setCfg, toast, onEditLink }) {
  const [expanded, setExpanded] = useState({});
  const nav = cfg.nav || [];
  const inNav = (key) => navIndexOf(nav, key) >= 0;
  const featByKey = {};
  cfg.features.forEach((f) => { featByKey[f.key] = f; });
  const visibleNav = nav.filter((n) => !n.hidden && !n.footOnly);
  const customLinks = nav.filter((n) => !featByKey[n.key]);

  /* 概览统计：仅统计「前台功能」——纯权限项（管理后台 / 全校锡锡等）在「角色默认」里按角色配置，不占本页 */
  const shownFeats = cfg.features.filter((f) => f.kind !== 'perm');
  const allFeats = [];
  shownFeats.forEach((f) => { allFeats.push(f); (f.children || []).forEach((ch) => allFeats.push(ch)); });
  const statTotal = allFeats.length;
  const statEnabled = allFeats.filter((f) => f.enabled !== false).length;
  const statDisabled = allFeats.filter((f) => f.enabled === false).length;
  const statApply = allFeats.filter((f) => f.gate === 'perm' && f.defaults && Object.values(f.defaults).every((v) => v === false)).length;

  /* 名称编辑：feature.label + （存在顶栏项时）nav.label 同步，保证前台顶栏即时反映 */
  const setLabel = (f, val) => {
    patchFeat(f.key, { label: val });
    if (inNav(f.key)) patchNav(f.key, { label: val });
  };
  /* 启用：频道整体停用或关键项（plaza / admin.*）停用 → 二次确认 */
  const setEnabled = async (key, childKey, v, label, kind) => {
    const critical = !childKey && (key === 'plaza' || key.startsWith('admin.'));
    const isChannel = kind === 'channel';
    if (!v && (isChannel || critical)) {
      const ok = await confirmDialog({
        title: isChannel ? '停用整个频道' : '停用关键功能',
        text: isChannel
          ? `确认停用频道「${label}」？该频道及其全部子功能将从前台隐藏，已登录用户也无法进入。`
          : `确认停用「${label}」？停用后该功能入口从前台隐藏，已登录用户也无法进入。`,
        okText: '停用', danger: true,
      });
      if (!ok) return;
    }
    patchFeat(key, { enabled: v }, childKey);
  };
  /* 顶栏显示（navHidden 取反）；存在顶栏项时同步 nav.hidden，令其真正从前台顶栏移除 */
  const setNavShown = (f, v) => {
    patchFeat(f.key, { navHidden: !v });
    if (inNav(f.key)) patchNav(f.key, { hidden: !v });
  };
  /* NEW 角标：优先写 nav 项；非顶栏功能写入 feature 冗余存储 */
  const setNew = (f, v) => { if (inNav(f.key)) patchNav(f.key, { isNew: v }); else patchFeat(f.key, { isNew: v }); };
  /* 排序 ↑↓：调整 nav 顺序（前台顶栏顺序） */
  const moveNav = (key, dir) => setCfg((c) => {
    const arr = (c.nav || []).slice();
    const i = navIndexOf(arr, key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= arr.length) return c;
    const [it] = arr.splice(i, 1);
    arr.splice(j, 0, it);
    return { ...c, nav: arr };
  });
  const removeCustom = async (key, label) => {
    const ok = await confirmDialog({ title: '删除自定义外链', text: `确认删除自定义外链「${label}」？`, okText: '删除', danger: true });
    if (!ok) return;
    setCfg((c) => ({ ...c, nav: (c.nav || []).filter((n) => n.key !== key) }));
    toast('已删除，保存配置后生效');
  };

  const routeText = (f) => f.route || f.href || (f.kind === 'perm' ? '（仅权限项）' : '—');

  /* 名称输入框按内容自适应宽度（不再固定过宽） */
  const nameWidth = (s) => {
    let w = 0;
    for (const ch of (s || '')) w += /[\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef]/.test(ch) ? 15.5 : 9.5;
    return Math.min(360, Math.max(120, Math.round(w) + 40));
  };
  /* 权限点输入同样按内容自适应：短的不留白、长的不裁 */
  const permWidth = (s) => Math.min(260, Math.max(124, (s || '').length * 8 + 34));

  /* 单个功能行（紧凑表格）：功能(类型+名称+键) | 路由 | 门槛 | 权限点 | 启用 | 顶栏 | NEW | 排序；频道展开子功能 */
  const renderFeatRow = (f) => {
    const isChannel = f.kind === 'channel' && (f.children || []).length > 0;
    const idx = navIndexOf(nav, f.key);
    const onNav = idx >= 0;
    const open = !!expanded[f.key];
    const isPerm = f.kind === 'perm';
    const gateIsPerm = (f.gate || 'guest') === 'perm';
    const kindCls = f.kind === 'perm' ? 'grey' : f.kind === 'external' ? 'green' : 'blue';
    const nameVal = ((onNav ? (nav[idx].label || f.label) : f.label) || '');
    return (
      <React.Fragment key={f.key}>
        <tr>
          <td>
            <div className="feat-cell">
              {isChannel ? (
                <button className="feat-chev" type="button" title={open ? '收起子功能' : '展开子功能'} onClick={() => setExpanded((p) => ({ ...p, [f.key]: !p[f.key] }))}>
                  <Icon name="chevR" size={12} style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }} />
                </button>
              ) : <span className="feat-chev-sp" />}
              <span className={`v2-tag ${kindCls}`}>{KIND_LABELS[f.kind] || '功能'}</span>
              <input className="v2-fm-i feat-name" style={{ width: nameWidth(nameVal) }} value={nameVal} title={onNav ? '对应前台顶栏显示的名称' : '功能名称（未列入前台顶栏）'} onChange={(e) => setLabel(f, e.target.value)} />
              <span className="feat-key">{f.key}</span>
            </div>
          </td>
          <td><span className="feat-route" title={routeText(f)}>{routeText(f)}</span></td>
          <td>{isPerm ? <span className="feat-na">—</span> : <Select value={f.gate || 'guest'} onChange={(v) => patchFeat(f.key, { gate: v })} options={GATES.map(([k, lb]) => ({ value: k, label: lb }))} />}</td>
          <td>{isPerm ? <span className="feat-na">—</span> : <input className="v2-fm-i feat-perm" style={{ width: permWidth(f.permKey) }} value={f.permKey || ''} disabled={!gateIsPerm} placeholder={gateIsPerm ? '如 insight.funding' : '门槛非「需权限」'} onChange={(e) => patchFeat(f.key, { permKey: e.target.value || null })} />}</td>
          <td className="feat-c"><Switch on={f.enabled !== false} onChange={(v) => setEnabled(f.key, null, v, f.label, f.kind)} title="启用 / 停用" /></td>
          <td className="feat-c">{isPerm ? <span className="feat-na">—</span> : onNav ? <Switch on={!f.navHidden} onChange={(v) => setNavShown(f, v)} title="是否在顶栏显示" /> : <span className="feat-na" title="该功能未列入前台顶栏">—</span>}</td>
          <td className="feat-c"><Switch on={onNav ? !!nav[idx].isNew : !!f.isNew} onChange={(v) => setNew(f, v)} title="NEW 角标" /></td>
          <td className="feat-c" style={{ whiteSpace: 'nowrap' }}>{onNav ? (<><button className="v2-mini-btn" type="button" disabled={idx === 0} title="上移" onClick={() => moveNav(f.key, -1)}>↑</button><button className="v2-mini-btn" type="button" disabled={idx === nav.length - 1} title="下移" style={{ marginLeft: 4 }} onClick={() => moveNav(f.key, 1)}>↓</button></>) : <span className="feat-na">—</span>}</td>
        </tr>
        {isChannel && open && f.children.map((ch) => (
          <tr key={f.key + '.' + ch.key} className="feat-child-tr">
            <td>
              <div className="feat-cell" style={{ paddingLeft: 26 }}>
                <span className="feat-branch">└</span>
                <input className="v2-fm-i feat-name" style={{ width: nameWidth(ch.label) }} value={ch.label || ''} onChange={(e) => patchFeat(f.key, { label: e.target.value }, ch.key)} />
                <span className="feat-key">{ch.key}</span>
              </div>
            </td>
            <td><span className="feat-na">子功能</span></td>
            <td><Select value={ch.gate || 'guest'} onChange={(v) => patchFeat(f.key, { gate: v }, ch.key)} options={GATES.map(([k, lb]) => ({ value: k, label: lb }))} /></td>
            <td><input className="v2-fm-i feat-perm" style={{ width: permWidth(ch.permKey) }} value={ch.permKey || ''} disabled={(ch.gate || 'guest') !== 'perm'} placeholder="权限点" onChange={(e) => patchFeat(f.key, { permKey: e.target.value || null }, ch.key)} /></td>
            <td className="feat-c"><Switch on={ch.enabled !== false} onChange={(v) => setEnabled(f.key, ch.key, v, ch.label, 'child')} title="启用 / 停用" /></td>
            <td className="feat-c"><span className="feat-na">随频道</span></td>
            <td className="feat-c">
              <Select style={{ minWidth: 84 }} value={ch.status === 'planning' ? 'planning' : 'ready'} onChange={(v) => patchFeat(f.key, { status: v }, ch.key)} options={[{ value: 'ready', label: '已上线' }, { value: 'planning', label: '规划中' }]} />
            </td>
            <td />
          </tr>
        ))}
      </React.Fragment>
    );
  };

  const cols = ['功能', '路由', '门槛', '权限点', '启用', '顶栏', 'NEW', '排序'];
  const COLW = [null, 190, 96, 156, 60, 60, 56, 70]; // 功能列吃剩余宽度（整宽但不拉空控制列）

  return (
    <>
      {/* 概览（一行） */}
      <div className="feat-bar">
        <span><b>{statTotal}</b> 项功能</span>
        <span className="feat-sep" />
        <span className="feat-ok">已启用 {statEnabled}</span>
        <span className="feat-sep" />
        <span className="feat-off">已停用 {statDisabled}</span>
        <span className="feat-sep" />
        <span className="feat-apply">申请开通制 {statApply}</span>
        <span className="feat-navpreview" title={visibleNav.map((n) => n.label).join(' · ')}>顶栏：{visibleNav.length ? visibleNav.map((n) => n.label).join(' · ') : '（无）'}</span>
      </div>

      <div className="v2-tbl-wrap" style={{ marginTop: 10 }}>
        <table className="v2-table feat-tbl">
          <thead>
            <tr>{cols.map((c, i) => <th key={c} className={i >= 4 ? 'feat-c' : ''} style={COLW[i] ? { width: COLW[i] } : undefined}>{c}</th>)}</tr>
          </thead>
          <tbody>
            {GROUPS.filter((g) => g !== '权限项').map((g) => {
              const rows = cfg.features.filter((f) => f.group === g);
              if (!rows.length) return null;
              const on = rows.filter((f) => f.enabled !== false).length;
              return (
                <React.Fragment key={g}>
                  <tr className="feat-grp-tr"><td colSpan={8}><span className="feat-grp-name">{g}</span><span className="feat-grp-cnt">{on}/{rows.length} 启用</span></td></tr>
                  {rows.map(renderFeatRow)}
                </React.Fragment>
              );
            })}
            <tr className="feat-grp-tr"><td colSpan={8}><span className="feat-grp-name">自定义外链</span><span className="feat-grp-cnt">顶栏直接跳转的外部 / 自定义链接</span></td></tr>
            {customLinks.length ? customLinks.map((n) => (
              <tr key={n.key}>
                <td>
                  <div className="feat-cell">
                    <span className="feat-chev-sp" />
                    <span className="v2-tag green">外链</span>
                    <input className="v2-fm-i feat-name" style={{ width: nameWidth(n.label) }} value={n.label || ''} onChange={(e) => patchNav(n.key, { label: e.target.value })} />
                  </div>
                </td>
                <td><span className="feat-route" title={n.href}>{n.href || '（未填写链接）'}</span></td>
                <td colSpan={3}><span className="feat-na">—</span></td>
                <td className="feat-c"><Switch on={!n.hidden} onChange={(v) => patchNav(n.key, { hidden: !v })} title={n.footOnly ? '页脚显示（仅页脚导航，不进顶栏）' : '顶栏显示'} /></td>
                <td className="feat-c" />
                <td className="feat-c" style={{ whiteSpace: 'nowrap' }}>
                  <button className="v2-link" onClick={() => onEditLink({ ...n })}>编辑</button>
                  <button className="v2-link danger" onClick={() => removeCustom(n.key, n.label)}>删除</button>
                </td>
              </tr>
            )) : <tr><td colSpan={8} className="feat-empty">暂无自定义外链，点击下方「＋ 添加自定义外链」新增</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 10, fontSize: 12, color: 'var(--p-t4)' }}>
        纯权限项（管理后台、全校锡锡对话等）不在此页配置，请在「角色默认」中按角色勾选授权。
      </div>
    </>
  );
}

/* ================= Tab2：角色默认 ================= */
export function RoleMatrix({ cfg, setCfg, toast }) {
  const cellVal = (feat, role) => ((feat.defaults || {})[role] !== false);
  const setCell = (key, childKey, role, v) => setCfg((c) => ({
    ...c,
    features: c.features.map((f) => {
      if (childKey) {
        return f.key === key
          ? { ...f, children: (f.children || []).map((ch) => (ch.key === childKey ? { ...ch, defaults: { ...(ch.defaults || {}), [role]: v } } : ch)) }
          : f;
      }
      return f.key === key ? { ...f, defaults: { ...(f.defaults || {}), [role]: v } } : f;
    }),
  }));
  /* 整列全开 / 全关：全关为破坏性操作，走共享 Modal 二次确认 */
  const colAll = async (role, v) => {
    if (!v) {
      const ok = await confirmDialog({
        title: '整列全关',
        text: `确认将「${ROLE_LABEL[role]}」列的默认权限全部关闭？该角色默认将不再拥有相关功能（逐人授权仍可覆盖）。`,
        okText: '全部关闭', danger: true,
      });
      if (!ok) return;
    }
    setCfg((c) => ({
      ...c,
      features: c.features.map((f) => ({
        ...f,
        ...(f.permKey ? { defaults: { ...(f.defaults || {}), [role]: v } } : {}),
        children: (f.children || []).map((ch) => (ch.permKey ? { ...ch, defaults: { ...(ch.defaults || {}), [role]: v } } : ch)),
      })),
    }));
    toast(v ? `已整列开启「${ROLE_LABEL[role]}」` : `已整列关闭「${ROLE_LABEL[role]}」`);
  };

  const grouped = GROUPS.map((g) => {
    const items = [];
    cfg.features.filter((f) => f.group === g).forEach((f) => {
      items.push({ key: f.key, childKey: null, label: f.label, feat: f });
      (f.children || []).forEach((ch) => items.push({ key: f.key, childKey: ch.key, label: ch.label, feat: ch }));
    });
    return { group: g, items };
  }).filter((x) => x.items.length);

  return (
    <>
      <div className="v2-notice blue" style={{ marginBottom: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
        <span>下表为<b>角色默认</b>：新建 / 未单独授权的账号按此默认开通功能。已逐人授权的账号以个人授权为准，不受此处影响。</span>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table role-tbl">
          <thead>
            <tr>
              <th>功能 / 权限点</th>
              {ROLES.map(([r, lb]) => {
                const colItems = grouped.flatMap((g) => g.items);
                const allOn = colItems.length > 0 && colItems.every((it) => ((it.feat.defaults || {})[r] !== false));
                return (
                  <th key={r} style={{ textAlign: 'center', width: 150 }}>
                    <div>{lb}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center', marginTop: 5 }}>
                      <span style={{ fontSize: 11, color: 'var(--p-t4)' }}>整列</span>
                      <Switch on={allOn} onChange={(v) => colAll(r, v)} title={allOn ? '点击整列全关' : '点击整列全开'} />
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {grouped.map(({ group, items }) => (
              <React.Fragment key={group}>
                <tr className="feat-grp-tr"><td colSpan={1 + ROLES.length}><span className="feat-grp-name">{group}</span><span className="feat-grp-cnt">{items.length} 项</span></td></tr>
                {items.map((it) => (
                  <tr key={it.key + '.' + (it.childKey || 'self')}>
                    <td>
                      {it.childKey && <span className="feat-branch">└</span>}
                      <span style={{ color: 'var(--aink)', fontWeight: 500, paddingLeft: it.childKey ? 14 : 0 }}>{it.label}</span>
                      <span className="feat-key" style={{ marginLeft: 8 }} title={it.feat.permKey || ''}>{it.feat.permKey || '无需授权'}</span>
                    </td>
                    {ROLES.map(([r]) => (
                      <td key={r} style={{ textAlign: 'center' }}>
                        {it.feat.permKey
                          ? <Switch on={cellVal(it.feat, r)} onChange={(v) => setCell(it.key, it.childKey, r, v)} title={`${ROLE_LABEL[r]} · ${it.label}`} />
                          : <span className="feat-na" title="该功能无独立权限点，未登录可见，无需按角色授权">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ================= Tab3：数据权限（角色 → 数据范围） ================= */
function ScopeTab({ scopeCfg, setScopeCfg }) {
  const setRole = (role, v) => setScopeCfg((c) => ({ ...c, [role]: v }));
  return (
    <>
      <div className="v2-notice blue" style={{ marginBottom: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
        <span>数据范围决定可查看的数仓数据：<b>无</b>＝看不到任何数据；<b>本院</b>＝仅本学院；<b>全校</b>＝全部学院（学院归属为「全校」的账号以其学院设置优先）。此配置由 <code>sys_config: rbac.data_scope</code> 驱动，不写死在代码，保存后立即生效。</span>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th style={{ width: 220 }}>角色</th><th>数据范围</th></tr></thead>
          <tbody>
            {SCOPE_ROLES.map(([r, lb]) => (
              <tr key={r}>
                <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{lb}{r === 'guest' && <span className="feat-key" style={{ marginLeft: 6 }}>（固定）</span>}</td>
                <td>
                  {r === 'guest'
                    ? <span className="feat-na">无 —— 未登录不展示任何功能与数据</span>
                    : <Select style={{ minWidth: 160 }} value={scopeCfg[r] || 'college'} onChange={(v) => setRole(r, v)} options={SCOPE_OPTS.map(([v, vl]) => ({ value: v, label: vl }))} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ================= Tab4：对话配额（角色 → 每日 tokens 上限） ================= */
function QuotaTab({ quotaCfg, setQuotaCfg }) {
  const setDaily = (role, v) => setQuotaCfg((c) => ({ ...c, daily: { ...c.daily, [role]: v } }));
  return (
    <>
      <div className="v2-notice blue" style={{ marginBottom: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
        <span>每日对话 token 配额（自然日 0 点恢复，广场 + 工作台合计）。<b>-1 = 不限</b>；关闭总开关时只记录用量、不拦截对话。此配置由 <code>sys_config: llm.quota</code> 驱动，保存后 ≤60 秒生效。</span>
      </div>
      <div className="v2-fm-row" style={{ marginBottom: 14 }}>
        <span className="v2-fm-label">拦截总开关</span>
        <div className="v2-fm-body"><div style={{ padding: '7px 0' }}><Switch on={!!quotaCfg.enabled} onChange={(v) => setQuotaCfg((c) => ({ ...c, enabled: v }))} /><span className="v2-fm-hint" style={{ display: 'inline-block', marginLeft: 9 }}>关闭时只记录用量，不拦截对话（建议先观察 1-2 天真实用量再开启）</span></div></div>
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th style={{ width: 220 }}>角色</th><th>每日 tokens 上限</th></tr></thead>
          <tbody>
            {ROLES.map(([r, lb]) => (
              <tr key={r}>
                <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{lb}</td>
                <td>
                  <input className="v2-fm-i" type="number" style={{ width: 180 }}
                    value={quotaCfg.daily[r] ?? QUOTA_DEFAULTS.daily[r]}
                    onChange={(e) => { const n = e.target.value === '' ? '' : Number(e.target.value); setDaily(r, Number.isNaN(n) ? '' : n); }} />
                  <span className="v2-fm-hint" style={{ marginLeft: 8 }}>-1 = 不限</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ================= 自定义外链编辑弹窗（共享 Modal） ================= */
function CustomLinkModal({ link, onClose, onSave }) {
  const [f, setF] = useState({ label: link.label || '', href: link.href || '', isNew: !!link.isNew });
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  return (
    <Modal title={link.key ? '编辑自定义外链' : '添加自定义外链'} width={560} onClose={onClose}
      footer={<>
        <button className="v2-btn ghost" onClick={onClose}>取消</button>
        <button className="v2-btn" onClick={() => onSave({ ...link, ...f })}>确定</button>
      </>}>
      <div className="v2-fm-row">
        <span className="v2-fm-label">名称</span>
        <div className="v2-fm-body"><input className="v2-fm-i" value={f.label} onChange={(e) => set('label', e.target.value)} placeholder="顶栏显示的名称" /></div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label req">链接地址</span>
        <div className="v2-fm-body"><input className="v2-fm-i" value={f.href} onChange={(e) => set('href', e.target.value)} placeholder="https://… 或 /feedback?source=web" /></div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">NEW 角标</span>
        <div className="v2-fm-body"><div style={{ padding: '7px 0' }}><Switch on={f.isNew} onChange={(v) => set('isNew', v)} /><span className="v2-fm-hint" style={{ display: 'inline-block', marginLeft: 9 }}>开启后顶栏名称旁显示 NEW 角标</span></div></div>
      </div>
    </Modal>
  );
}
