import React, { useEffect, useState } from 'react';
import { Icon, Switch, Pager, Modal, confirmDialog, Select } from './ui.jsx';

/* 管理后台·运维控制台页面集合：知识库治理 / 服务健康 / 登录日志 / 采集任务 / 敏感词 / 用量统计
 * 统一复用后台样式（.v2-page-head / .v2-card / .v2-table / .v2-tag / .v2-btn / .v2-notice / Pager / Switch） */
const API = import.meta.env.PROD ? '/agent-plaza/api/v1' : '/api/v1';
const token = () => localStorage.getItem('admin_token') || localStorage.getItem('user_token') || '';
async function aj(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: 'Bearer ' + token() } : {}) },
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({ code: 500, message: '响应非 JSON' }));
  if (j.code !== 200) throw new Error(j.message || ('HTTP ' + r.status));
  return j.data;
}
const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString());
const fmtSize = (b) => { b = Number(b) || 0; if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(1) + ' KB'; return (b / 1048576).toFixed(1) + ' MB'; };
const dot = (on) => <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: on ? 'var(--p-success)' : 'var(--p-danger)', marginRight: 8, verticalAlign: 'middle' }} />;

function Head({ title, sub, right }) {
  return (
    <div className="v2-page-head">
      <div><div className="v2-ph-title">{title}</div><div className="v2-ph-sub">{sub}</div></div>
      {right}
    </div>
  );
}

/* ================= 知识库治理 ================= */
export function KbAdminPage({ toast }) {
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [maxMb, setMaxMb] = useState({ private: 100, dept: 500, public: 2048 });
  const [detail, setDetail] = useState(null);
  const [files, setFiles] = useState(null);
  const [edit, setEdit] = useState(null);
  const [creating, setCreating] = useState(null);
  const load = () => aj('GET', '/kb/admin/list').then(setList).catch((e) => { setList([]); toast('加载失败：' + e.message); });
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const keys = ['private', 'dept', 'public'];
    Promise.all(keys.map((k) => fetch(API + '/configs/kb.max_size_mb.' + k).then((r) => r.json()).catch(() => ({})))).then((js) => {
      setMaxMb((prev) => { const m = { ...prev }; keys.forEach((k, i) => { const v = parseInt(((js[i].data || {}).configValue) || '', 10); if (v > 0) m[k] = v; }); return m; });
    }).catch(() => {});
  }, []);

  const audit = async (kb, approve) => {
    try { await aj('POST', `/kb/admin/${kb.id}/audit?approve=${approve}`, {}); toast(approve ? `已通过「${kb.name}」` : `已驳回「${kb.name}」`); load(); }
    catch (e) { toast('操作失败：' + e.message); }
  };
  const del = async (kb) => {
    if (!(await confirmDialog({ title: '删除知识库', text: `确认删除「${kb.name}」？将连带删除其文件、知识块与向量，不可恢复。`, okText: '删除', danger: true }))) return;
    try { await aj('DELETE', `/kb/admin/${kb.id}`); toast('已删除'); if (detail && detail.id === kb.id) setDetail(null); load(); } catch (e) { toast('删除失败：' + e.message); }
  };
  const openDetail = (kb) => {
    setDetail(kb); setFiles(null);
    setEdit({ name: kb.name, description: kb.description || '', visibility: kb.visibility });
    aj('GET', `/kb/${kb.id}/files`).then(setFiles).catch((e) => { setFiles([]); toast('文件加载失败：' + e.message); });
  };
  const reloadFiles = () => aj('GET', `/kb/${detail.id}/files`).then(setFiles).catch(() => {});
  const delFile = async (f) => {
    if (!(await confirmDialog({ title: '删除文件', text: `确认删除「${f.name}」？其知识块与向量一并删除。`, okText: '删除', danger: true }))) return;
    try { await aj('DELETE', `/kb/${detail.id}/files/${f.id}`); toast('已删除'); reloadFiles(); load(); } catch (e) { toast('删除失败：' + e.message); }
  };
  const rebuild = async (f) => {
    try { await aj('POST', `/kb/${detail.id}/files/${f.id}/rebuild`, {}); toast('已重新处理：' + f.name); reloadFiles(); } catch (e) { toast('重建失败：' + e.message); }
  };
  const saveInfo = async () => {
    try { await aj('PUT', `/kb/admin/${detail.id}`, edit); toast('已保存'); setDetail(null); load(); } catch (e) { toast('保存失败：' + e.message); }
  };
  const doCreate = async () => {
    const name = (creating.name || '').trim();
    if (!name) { toast('请填写库名称'); return; }
    try { await aj('POST', '/kb', { name, visibility: creating.visibility, description: creating.description || '' }); toast('已创建'); setCreating(null); load(); } catch (e) { toast('创建失败：' + e.message); }
  };

  if (!list) return <Head title="知识库管理" sub="全部知识库总览与治理" />;
  const vis = { public: '公开库', dept: '部门库', private: '个人库' };
  const rows = list.filter((k) => !q || ((k.name || '') + (k.description || '')).toLowerCase().includes(q.toLowerCase()));
  const sizeCell = (k) => {
    const lim = maxMb[k.visibility] || 500;
    const used = (Number(k.sizeBytes) || 0) / 1048576;
    const pct = Math.min(100, (used / lim) * 100);
    return (
      <div style={{ minWidth: 130 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--p-t4)' }}>
          <span>{fmtSize(k.sizeBytes)}</span><span>/ {lim} MB</span>
        </div>
        <div style={{ height: 5, borderRadius: 3, background: 'var(--p-fill)', marginTop: 4, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: pct + '%', background: pct > 90 ? 'var(--p-danger)' : 'var(--el-primary)' }} />
        </div>
      </div>
    );
  };
  return (<>
    <Head title="知识库管理" sub={`全部知识库治理 · 共 ${list.length} 个`} right={<button className="v2-btn" onClick={() => setCreating({ name: '', visibility: 'private', description: '' })}><Icon name="plus" size={14} /> 新建库</button>} />
    <div className="v2-filter-bar">
      <input className="v2-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索 库名 / 描述" style={{ width: 260 }} />
    </div>
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th>名称</th><th>可见范围</th><th>状态</th><th style={{ textAlign: 'right' }}>文件</th><th style={{ textAlign: 'right' }}>知识块</th><th style={{ textAlign: 'right' }}>问答</th><th>容量</th><th>操作</th></tr></thead>
        <tbody>
          {rows.map((k) => (
            <tr key={k.id}>
              <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{k.name}{k.description ? <span style={{ color: 'var(--p-t4)', fontWeight: 400, marginLeft: 8, fontSize: 12 }}>{k.description}</span> : null}</td>
              <td><span className="v2-tag blue">{vis[k.visibility] || k.visibility}</span></td>
              <td><span className={`v2-tag ${k.status === 'ok' ? 'ok' : k.status === 'pending' ? 'mid' : 'off'}`}>{k.status === 'ok' ? '已上线' : k.status === 'pending' ? '待审核' : '已驳回'}</span></td>
              <td className="num" style={{ textAlign: 'right' }}>{fmt(k.fileCount)}</td>
              <td className="num" style={{ textAlign: 'right' }}>{fmt(k.chunkCount)}</td>
              <td className="num" style={{ textAlign: 'right' }}>{fmt(k.qaCount)}</td>
              <td>{sizeCell(k)}</td>
              <td>
                <button className="v2-link" onClick={() => openDetail(k)}>详情</button>
                {k.status === 'pending' && <><button className="v2-link" onClick={() => audit(k, true)}>通过</button><button className="v2-link" onClick={() => audit(k, false)}>驳回</button></>}
                <button className="v2-link danger" onClick={() => del(k)}>删除</button>
              </td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={8} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无知识库</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="v2-notice blue" style={{ marginTop: 14 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>前台「知识库中心」负责上传/检索；此处可审核、查看文件、删除/重建文件、修改库信息与新建库。公开库/部门库需「知识库管理」权限（kb.manage）创建维护，未授权用户只读（预览/检索）；公开库创建后默认「待审核」，审核通过才对全员可见；单库容量上限按可见范围来自「基础配置 · kb.max_size_mb.private/dept/public」。</span></div>

    {detail && (
      <Modal title={`知识库详情 · ${detail.name}`} width={820} onClose={() => setDetail(null)}
        footer={<><button className="v2-btn ghost" onClick={() => setDetail(null)}>关闭</button><button className="v2-btn" onClick={saveInfo}>保存信息</button></>}>
        <div className="v2-fm-row"><label>名称</label><input className="v2-fm-i" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
        <div className="v2-fm-row"><label>描述</label><input className="v2-fm-i" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} placeholder="可选" /></div>
        <div className="v2-fm-row"><label>可见范围</label>
          <select className="v2-select" value={edit.visibility} onChange={(e) => setEdit({ ...edit, visibility: e.target.value })}>
            <option value="private">个人库</option><option value="dept">部门库</option><option value="public">公开库</option>
          </select>
          <span style={{ fontSize: 11.5, color: 'var(--p-t4)', marginLeft: 10 }}>改为公开库将重新进入「待审核」</span>
        </div>
        <div style={{ marginTop: 14, fontSize: 13, fontWeight: 600, color: 'var(--aink)' }}>文件（{files ? files.length : '…'}）</div>
        <div className="v2-tbl-wrap" style={{ marginTop: 8, maxHeight: 320, overflow: 'auto' }}>
          <table className="v2-table">
            <thead><tr><th>文件</th><th>状态</th><th style={{ textAlign: 'right' }}>大小</th><th style={{ textAlign: 'right' }}>块</th><th style={{ textAlign: 'right' }}>问答</th><th>操作</th></tr></thead>
            <tbody>
              {(files || []).map((f) => (
                <tr key={f.id}>
                  <td style={{ color: 'var(--aink)' }}>{f.name}</td>
                  <td><span className={`v2-tag ${f.status === 'done' ? 'ok' : f.status === 'failed' ? 'off' : 'mid'}`}>{f.status === 'done' ? '已完成' : f.status === 'failed' ? '失败' : (f.stage || '处理中')}</span></td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmtSize(f.sizeBytes)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(f.chunkCount)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(f.qaCount)}</td>
                  <td><button className="v2-link" onClick={() => rebuild(f)}>重建</button><button className="v2-link danger" onClick={() => delFile(f)}>删除</button></td>
                </tr>
              ))}
              {files && !files.length && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: 'var(--p-t4)' }}>该库暂无文件</td></tr>}
              {!files && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: 'var(--p-t4)' }}>加载中…</td></tr>}
            </tbody>
          </table>
        </div>
      </Modal>
    )}

    {creating && (
      <Modal title="新建知识库" width={520} onClose={() => setCreating(null)}
        footer={<><button className="v2-btn ghost" onClick={() => setCreating(null)}>取消</button><button className="v2-btn" onClick={doCreate}>创建</button></>}>
        <div className="v2-fm-row"><label>名称</label><input className="v2-fm-i" value={creating.name} onChange={(e) => setCreating({ ...creating, name: e.target.value })} placeholder="如：XX学院制度库" /></div>
        <div className="v2-fm-row"><label>可见范围</label>
          <select className="v2-select" value={creating.visibility} onChange={(e) => setCreating({ ...creating, visibility: e.target.value })}>
            <option value="private">个人库</option><option value="dept">部门库</option><option value="public">公开库</option>
          </select>
        </div>
        <div className="v2-fm-row"><label>描述</label><input className="v2-fm-i" value={creating.description} onChange={(e) => setCreating({ ...creating, description: e.target.value })} placeholder="可选" /></div>
        <div className="v2-notice blue" style={{ marginTop: 6 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>公开库创建后为「待审核」；个人库/部门库即时可用。文件仍在前台「知识库中心」上传。</span></div>
      </Modal>
    )}
  </>);
}

/* ================= 服务健康 ================= */
export function HealthPage({ toast }) {
  const [list, setList] = useState(null);
  const load = () => aj('GET', '/admin/health').then(setList).catch((e) => { setList([]); toast('探测失败：' + e.message); });
  useEffect(() => { load(); }, []);
  return (<>
    <Head title="服务健康" sub="依赖服务在线状态 · TCP 可达性探测" right={<button className="v2-btn ghost" onClick={load}><Icon name="back" size={14} style={{ transform: 'rotate(180deg)' }} /> 重新探测</button>} />
    {!list ? <div className="v2-loading">探测中…</div> : (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
        {list.map((s) => (
          <div key={s.name} className="v2-card">
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--aink)' }}>{dot(s.online)}{s.name}</div>
            <div style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 8, fontFamily: 'ui-monospace,Menlo,monospace', wordBreak: 'break-all' }}>{s.detail || s.url || '—'}</div>
            <div style={{ marginTop: 8 }}><span className={`v2-tag ${s.online ? 'ok' : 'off'}`}>{s.online ? '在线' : '离线'}</span>{s.ms != null && <span style={{ fontSize: 11, color: 'var(--p-t4)', marginLeft: 8 }}>{s.ms} ms</span>}</div>
          </div>
        ))}
      </div>
    )}
  </>);
}

/* ================= 登录日志 ================= */
export function LoginLogsPage({ toast }) {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [kw, setKw] = useState('');
  const [sf, setSf] = useState('');
  const load = () => aj('GET', `/admin/login-logs?page=${page}&size=20${kw ? '&keyword=' + encodeURIComponent(kw) : ''}${sf ? '&success=' + sf : ''}`)
    .then(setData).catch((e) => { setData({ records: [], total: 0 }); toast('加载失败：' + e.message); });
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [page, kw, sf]);
  const rows = (data && data.records) || [];
  return (<>
    <Head title="登录日志" sub={`账号 / CAS 登录审计 · 共 ${data ? data.total : '—'} 条`} />
    <div className="v2-filter-bar">
      <input className="v2-search" value={kw} onChange={(e) => { setKw(e.target.value); setPage(1); }} placeholder="搜索 账号 / 昵称 / IP" style={{ width: 240 }} />
      <select className="v2-select" value={sf} onChange={(e) => { setSf(e.target.value); setPage(1); }}>
        <option value="">全部结果</option><option value="1">成功</option><option value="0">失败</option>
      </select>
    </div>
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th style={{ width: 152 }}>时间</th><th>账号</th><th>昵称</th><th>方式</th><th>结果</th><th>IP</th><th>浏览器</th></tr></thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id}>
              <td style={{ color: 'var(--p-t3)', fontSize: 12 }}>{(l.createTime || '').replace('T', ' ').slice(0, 19)}</td>
              <td style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12 }}>{l.username}</td>
              <td>{l.nickname || '—'}</td>
              <td><span className="v2-tag blue">{l.method === 'cas' ? 'CAS' : l.method === 'wecom' ? '企微' : '账号'}</span></td>
              <td><span className={`v2-tag ${l.success === 1 ? 'ok' : 'off'}`}>{l.success === 1 ? '成功' : '失败'}</span>{l.success !== 1 && l.msg ? <span style={{ fontSize: 11, color: 'var(--p-t4)', marginLeft: 6 }}>{l.msg}</span> : null}</td>
              <td style={{ fontSize: 12, color: 'var(--p-t3)' }}>{l.ip || '—'}</td>
              <td style={{ fontSize: 11, color: 'var(--p-t4)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={l.ua || ''}>{l.ua || '—'}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无登录记录</td></tr>}
        </tbody>
      </table>
      <div className="v2-tbl-foot"><span>共 {data ? data.total : 0} 条</span><Pager page={page} total={data ? data.total : 0} size={20} onPage={setPage} /></div>
    </div>
  </>);
}

/* ================= 数据抓取（行业动态 / 就业推荐） ================= */
const pickDate = (v, len = 10) => (v ? String(v).replace('T', ' ').slice(0, len) : '—');

function StatCard({ label, value, sub }) {
  return (
    <div className="v2-card">
      <div className="ct">{label}</div>
      <div style={{ fontSize: 22, fontWeight: 600, color: 'var(--aink)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: 'var(--p-t4)', marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

/* 定时周期编辑器：读写 186 本机 crontab */
const CRON_PRESETS = [
  ['*/5 * * * *', '每 5 分钟'],
  ['*/10 * * * *', '每 10 分钟'],
  ['*/15 * * * *', '每 15 分钟'],
  ['*/30 * * * *', '每 30 分钟'],
  ['0 * * * *', '每小时'],
  ['0 */2 * * *', '每 2 小时'],
  ['0 */6 * * *', '每 6 小时'],
];
function CronEdit({ task, expr, toast, onSaved }) {
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState('*/10 * * * *');
  const [preset, setPreset] = useState('');
  const [busy, setBusy] = useState(false);
  const start = () => {
    const e = expr || '';
    setVal(e || '*/10 * * * *');
    setPreset(CRON_PRESETS.some((p) => p[0] === e) ? e : 'custom');
    setOpen(true);
  };
  const save = async () => {
    setBusy(true);
    try {
      const e = await aj('POST', '/admin/jobs/cron', { task, expr: val });
      toast('定时周期已更新：' + e);
      setOpen(false);
      if (onSaved) onSaved(e);
    } catch (e) { toast('保存失败：' + e.message); }
    setBusy(false);
  };
  return (<>
    <button className="v2-link" onClick={start}>修改周期</button>
    {open && (
      <Modal title="修改定时任务" width={520} onClose={() => setOpen(false)}
        footer={<><button className="v2-btn ghost" onClick={() => setOpen(false)}>取消</button><button className="v2-btn" disabled={busy} onClick={save}>{busy ? '保存中…' : '保存'}</button></>}>
        <div className="v2-fm-row"><label>常用频率</label>
          <Select value={preset} onChange={(v) => { setPreset(v); if (v !== 'custom') setVal(v); }}
            options={[{ value: 'custom', label: '自定义' }, ...CRON_PRESETS.map(([v, l]) => ({ value: v, label: `${l}（${v}）` }))]} style={{ width: 300 }} />
        </div>
        <div className="v2-fm-row"><label>Cron</label><input className="v2-fm-i" style={{ flex: '0 0 auto', width: 300 }} value={val} onChange={(e) => { setVal(e.target.value); setPreset('custom'); }} placeholder="*/30 * * * *" /></div>
        <div className="v2-notice blue" style={{ marginTop: 6 }}>
          <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
          <span>5 段表达式：分 时 日 月 周。保存后立即写入 186 本机 crontab，下一轮按新周期执行；正在运行的一轮不受影响。</span>
        </div>
      </Modal>
    )}
  </>);
}

function LogCard({ lines }) {
  return (
    <div className="v2-card" style={{ marginTop: 14 }}>
      <div className="ct">最近日志</div>
      <pre style={{ margin: '8px 0 0', fontSize: 11.5, lineHeight: 1.7, color: 'var(--p-t2)', whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: 240, overflow: 'auto' }}>{(lines || []).join('\n') || '（暂无日志）'}</pre>
    </div>
  );
}

/* ---- 行业动态（行业指令）---- */
function IndustryScrapeTab({ toast }) {
  const [st, setSt] = useState(null);
  const [ov, setOv] = useState(null);
  const [doms, setDoms] = useState([]);
  const [news, setNews] = useState(null);
  const [page, setPage] = useState(1);
  const [dom, setDom] = useState('');
  const [kwInput, setKwInput] = useState('');
  const [kw, setKw] = useState('');
  const [busy, setBusy] = useState(false);
  const domName = (code) => (doms.find((d) => d.code === code) || {}).name || code || '—';

  useEffect(() => { const t = setTimeout(() => { setKw(kwInput); setPage(1); }, 300); return () => clearTimeout(t); }, [kwInput]);
  const loadStatus = () => aj('GET', '/admin/industry').then(setSt).catch(() => setSt(null));
  const loadOv = () => aj('GET', '/industry/admin/overview').then(setOv).catch(() => setOv(null));
  const loadDoms = () => aj('GET', '/industry/admin/domains').then((d) => setDoms(d || [])).catch(() => setDoms([]));
  const loadNews = (p) => aj('GET', `/industry/admin/news?domain=${encodeURIComponent(dom)}&keyword=${encodeURIComponent(kw)}&page=${p || page}&size=10`)
    .then((d) => { setNews(d); if (p) setPage(p); }).catch((e) => { setNews({ list: [], total: 0 }); toast('资讯加载失败：' + e.message); });
  useEffect(() => { loadStatus(); loadOv(); loadDoms(); }, []);
  useEffect(() => { loadNews(1); }, [dom, kw]);

  const run = async () => {
    setBusy(true);
    try {
      const m = await aj('POST', '/admin/industry/run', {});
      toast(m || '已触发行业资讯采集');
      setTimeout(() => { loadStatus(); loadOv(); loadNews(); }, 6000);
    } catch (e) { toast('触发失败：' + e.message); }
    setBusy(false);
  };

  const rows = (news && news.list) || [];
  return (<>
    <div className="v2-filter-bar">
      <span style={{ fontSize: 12, color: 'var(--p-t4)' }}>{st ? `采集器：${st.name}` : '采集器状态加载中…'}</span>
      <span style={{ marginLeft: 'auto' }} />
      <CronEdit task="industry" expr={st && st.cronExpr} toast={toast} onSaved={loadStatus} />
      <button className="v2-btn" onClick={run} disabled={busy}>{busy ? '触发中…' : '立即抓取'}</button>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14 }}>
      <StatCard label="资讯总量" value={ov ? fmt(ov.total) : '—'} sub="有效资讯（全部行业域）" />
      <StatCard label="今日新增" value={ov ? fmt(ov.today) : '—'} sub="今天入库的资讯" />
      <StatCard label="采集源" value={ov ? `${ov.sourcesEnabled || 0}/${ov.sources || 0}` : '—'} sub={ov && ov.sourcesFailing ? `异常源 ${ov.sourcesFailing} 个` : '启用 / 配置总数'} />
      <StatCard label="采集周期" value={st ? (st.cron || '—').split('（')[0] : '—'} sub={st ? '定时任务（186 本机）' : ''} />
    </div>
    <LogCard lines={st && st.logTail} />
    <div className="v2-card" style={{ marginTop: 14 }}>
      <div className="ct" style={{ marginBottom: 10 }}>抓取数据列表</div>
      <div className="v2-filter-bar" style={{ marginBottom: 12 }}>
        <Select value={dom} onChange={(v) => { setDom(v); setPage(1); }} options={[{ value: '', label: '全部行业域' }, ...doms.map((d) => ({ value: d.code, label: d.name }))]} />
        <input className="v2-search" value={kwInput} onChange={(e) => setKwInput(e.target.value)} placeholder="搜索标题" style={{ width: 220 }} />
        {(dom || kw) && <button className="v2-link" onClick={() => { setDom(''); setKwInput(''); setKw(''); setPage(1); }}>清除筛选</button>}
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th>标题</th><th style={{ width: 110 }}>行业域</th><th style={{ width: 150 }}>采集源</th><th style={{ width: 110 }}>发布时间</th><th style={{ width: 110 }}>抓取时间</th></tr></thead>
          <tbody>
            {rows.map((n) => (
              <tr key={n.id}>
                <td style={{ maxWidth: 460 }}>
                  {n.url ? <a className="v2-link" href={n.url} target="_blank" rel="noreferrer" title={n.title}>{n.title}</a> : n.title}
                </td>
                <td><span className="v2-tag blue">{domName(n.domain)}</span></td>
                <td style={{ fontSize: 12, color: 'var(--p-t3)' }}>{n.sourceName || '—'}</td>
                <td className="num">{pickDate(n.publishDate)}</td>
                <td className="num">{pickDate(n.fetchedAt, 16)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--p-t4)' }}>{news ? '没有匹配的资讯' : '加载中…'}</td></tr>}
          </tbody>
        </table>
        <div className="v2-tbl-foot"><span>共 {news ? news.total : 0} 条</span><Pager page={page} total={news ? news.total : 0} size={10} onPage={(p) => { setPage(p); loadNews(p); }} /></div>
      </div>
    </div>
    <Fold title="采集源管理" hint={`${(doms || []).length} 个行业域 · 新建 / 编辑 / 启停`}>
      <IndustrySourcesCard toast={toast} doms={doms} />
    </Fold>
    <Fold title="行业域配置" hint="资讯归类与按学院/专业推送的匹配口径">
      <IndustryDomainsCard toast={toast} />
    </Fold>
  </>);
}

/* ---- 就业推荐（岗位采集）---- */
function EmploymentScrapeTab({ toast }) {
  const [st, setSt] = useState(null);
  const [list, setList] = useState(null);
  const [page, setPage] = useState(1);
  const [src, setSrc] = useState('');
  const [staff, setStaff] = useState('active');
  const [kwInput, setKwInput] = useState('');
  const [kw, setKw] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const t = setTimeout(() => { setKw(kwInput); setPage(1); }, 300); return () => clearTimeout(t); }, [kwInput]);
  const loadStatus = () => aj('GET', '/admin/jobs').then(setSt).catch((e) => { setSt(null); toast('加载失败：' + e.message); });
  const loadList = (p) => aj('GET', `/admin/jobs/employment/list?page=${p || page}&size=20&q=${encodeURIComponent(kw)}&source=${encodeURIComponent(src)}&status=${encodeURIComponent(staff)}`)
    .then((d) => { setList(d); if (p) setPage(p); }).catch((e) => { setList({ records: [], total: 0 }); toast('岗位加载失败：' + e.message); });
  useEffect(() => { loadStatus(); }, []);
  useEffect(() => { loadList(1); }, [kw, src, staff]);
  const s = (st && st.stats) || {};
  const state = (st && st.state) || {};
  const run = async () => {
    setBusy(true);
    try {
      const m = await aj('POST', '/admin/jobs/employment/run', {});
      toast(m || '已触发');
      setTimeout(() => { loadStatus(); loadList(); }, 6000);
    } catch (e) { toast('触发失败：' + e.message); }
    setBusy(false);
  };
  const rows = (list && list.records) || [];
  return (<>
    <div className="v2-filter-bar">
      <span style={{ fontSize: 12, color: 'var(--p-t4)' }}>{st ? `采集器：${st.name}` : '采集器状态加载中…'}</span>
      <span style={{ marginLeft: 'auto' }} />
      <CronEdit task="employment" expr={st && st.cronExpr} toast={toast} onSaved={loadStatus} />
      <button className="v2-btn" onClick={run} disabled={busy}>{busy ? '触发中…' : '立即抓取'}</button>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14 }}>
      <StatCard label="有效岗位" value={s.activeTotal != null ? fmt(s.activeTotal) : '—'} sub={s.total != null ? `库内累计 ${fmt(s.total)} 条` : 'status=active'} />
      <StatCard label="今日新增" value={s.todayNew != null ? fmt(s.todayNew) : '—'} sub="今天入库 / 更新的岗位" />
      <StatCard label="数据源" value={s.bySource ? s.bySource.length : '—'} sub={s.bySource && s.bySource.length ? s.bySource.map((x) => `${x.source} ${fmt(x.n)}`).join(' · ') : '91job / 高校人才网'} />
      <StatCard label="采集周期" value={st ? (st.cron || '—').split('（')[0] : '—'} sub={state.cooldownSec > 0 ? `限流冷却中（约 ${Math.ceil(state.cooldownSec / 60)} 分钟）` : (state.page != null ? `正常翻页 · 当前第 ${state.page} 页` : '定时任务（186 本机）')} />
    </div>
    <div style={{ fontSize: 12, color: 'var(--p-t4)', marginTop: 10 }}>
      最近入库：{s.lastFetchedAt ? pickDate(s.lastFetchedAt, 16) : '—'}
      {s.lastFetchedAt ? '' : '（尚无入库记录）'}
    </div>
    <LogCard lines={st && st.logTail} />
    <div className="v2-card" style={{ marginTop: 14 }}>
      <div className="ct" style={{ marginBottom: 10 }}>抓取数据列表</div>
      <div className="v2-filter-bar" style={{ marginBottom: 12 }}>
        <Select value={src} onChange={(v) => { setSrc(v); setPage(1); }} options={[{ value: '', label: '全部数据源' }, { value: '91job', label: '江苏 91job' }, { value: 'gaoxiaojob', label: '高校人才网' }]} />
        <Select value={staff} onChange={(v) => { setStaff(v); setPage(1); }} options={[{ value: 'active', label: '有效岗位' }, { value: 'expired', label: '已过期' }, { value: '', label: '全部状态' }]} />
        <input className="v2-search" value={kwInput} onChange={(e) => setKwInput(e.target.value)} placeholder="搜索岗位 / 单位" style={{ width: 220 }} />
        {(src || staff !== 'active' || kw) && <button className="v2-link" onClick={() => { setSrc(''); setStaff('active'); setKwInput(''); setKw(''); setPage(1); }}>清除筛选</button>}
      </div>
      <div className="v2-tbl-wrap">
        <table className="v2-table">
          <thead><tr><th>岗位</th><th style={{ width: 160 }}>单位</th><th style={{ width: 90 }}>城市</th><th style={{ width: 110 }}>薪资</th><th style={{ width: 110 }}>学历</th><th style={{ width: 90 }}>来源</th><th style={{ width: 120 }}>抓取时间</th></tr></thead>
          <tbody>
            {rows.map((j) => (
              <tr key={j.id}>
                <td style={{ maxWidth: 380 }}>
                  {j.url ? <a className="v2-link" href={j.url} target="_blank" rel="noreferrer" title={j.title}>{j.title}</a> : j.title}
                </td>
                <td style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={j.company || ''}>{j.company || '—'}</td>
                <td>{j.city || '—'}</td>
                <td style={{ fontSize: 12 }}>{j.salaryText || j.salary_text || '—'}</td>
                <td style={{ fontSize: 12, color: 'var(--p-t3)' }}>{j.eduReq || j.edu_req || '—'}</td>
                <td><span className={`v2-tag ${j.source === '91job' ? 'blue' : 'green'}`}>{j.source === '91job' ? '91job' : (j.source === 'gaoxiaojob' ? '高校人才网' : j.source)}</span></td>
                <td className="num">{pickDate(j.fetchedAt || j.fetched_at, 16)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--p-t4)' }}>{list ? '没有匹配的岗位' : '加载中…'}</td></tr>}
          </tbody>
        </table>
        <div className="v2-tbl-foot"><span>共 {list ? list.total : 0} 条</span><Pager page={page} total={list ? list.total : 0} size={20} onPage={(p) => { setPage(p); loadList(p); }} /></div>
      </div>
    </div>
  </>);
}

/* ---- 采集源与域配置（并入数据抓取，替代原「行业资讯」页）---- */
function Fold({ title, hint, children }) {
  return (
    <details className="v2-card" style={{ marginTop: 14 }}>
      <summary style={{ cursor: 'pointer', fontSize: 13.5, fontWeight: 600, color: 'var(--aink)', display: 'flex', alignItems: 'center', gap: 8, listStyle: 'none' }}>
        <span style={{ fontSize: 10, color: 'var(--p-t4)' }}>▶</span>{title}
        {hint && <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--p-t4)' }}>{hint}</span>}
      </summary>
      <div style={{ marginTop: 12 }}>{children}</div>
    </details>
  );
}

function IndustrySourcesCard({ toast, doms }) {
  const [sources, setSources] = useState(null);
  const [form, setForm] = useState(null);   // null=不显示；{id?,domain,name,url,kind,listPattern,fetchGap}
  const load = () => aj('GET', '/industry/admin/sources').then(setSources).catch((e) => { setSources([]); toast('资讯源加载失败：' + e.message); });
  useEffect(() => { load(); }, []);
  const domName = (c) => (doms.find((d) => d.code === c) || {}).name || c || '—';
  const save = async () => {
    if (!form.name || !form.url || !form.domain) return toast('请填写名称/地址/行业域');
    try {
      if (form.id) await aj('PUT', `/industry/admin/sources/${form.id}`, form);
      else await aj('POST', '/industry/admin/sources', form);
      setForm(null); toast('已保存'); load();
    } catch (e) { toast('保存失败：' + e.message); }
  };
  const toggle = async (s, v) => { try { await aj('PUT', `/industry/admin/sources/${s.id}`, { ...s, enabled: v ? 1 : 0 }); load(); } catch (e) { toast('失败：' + e.message); } };
  return (<>
    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
      <button className="v2-btn ghost" onClick={() => setForm({ domain: doms[0] ? doms[0].code : 'zhizao', name: '', url: '', kind: 'html', listPattern: '', fetchGap: 3 })}>新建源</button>
    </div>
    {form && (
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 12px' }}>
        <Select value={form.domain} onChange={(v) => setForm({ ...form, domain: v })} options={doms.map((d) => ({ value: d.code, label: d.name }))} />
        <input className="v2-fm-i" style={{ width: 160 }} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="源名称" />
        <input className="v2-fm-i" style={{ flex: 1, minWidth: 240 }} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="列表页/RSS 地址" />
        <Select value={form.kind} onChange={(v) => setForm({ ...form, kind: v })} options={[{ value: 'html', label: 'html' }, { value: 'rss', label: 'rss' }]} />
        <input className="v2-fm-i" style={{ flex: 1, minWidth: 240 }} value={form.listPattern || ''} onChange={(e) => setForm({ ...form, listPattern: e.target.value })} placeholder="html 链接正则（group1=href group2=标题）" />
        <button className="v2-btn" onClick={save}>保存</button>
        <button className="v2-btn ghost" onClick={() => setForm(null)}>取消</button>
      </div>
    )}
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th>源</th><th>行业域</th><th>类型</th><th>最近采集</th><th>状态</th><th style={{ width: 70 }}>启用</th><th>操作</th></tr></thead>
        <tbody>
          {(sources || []).map((s) => (
            <tr key={s.id}>
              <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{s.name}</td>
              <td>{domName(s.domain)}</td>
              <td style={{ color: 'var(--p-t3)' }}>{s.kind}</td>
              <td style={{ color: 'var(--p-t3)', fontSize: 12 }}>{s.lastFetchAt ? String(s.lastFetchAt).replace('T', ' ').slice(0, 16) : '—'}</td>
              <td>{s.lastStatus === 'ok' ? <span className="v2-tag ok">正常</span> : s.lastStatus === 'fail' ? <span className="v2-tag mid">失败×{s.failStreak}</span> : <span className="v2-tag off">未采</span>}</td>
              <td><Switch on={s.enabled === 1} onChange={(v) => toggle(s, v)} /></td>
              <td><button className="v2-link" onClick={() => setForm({ ...s })}>编辑</button></td>
            </tr>
          ))}
          {sources && !sources.length && <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无资讯源</td></tr>}
          {!sources && <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>加载中…</td></tr>}
        </tbody>
      </table>
    </div>
  </>);
}

function IndustryDomainsCard({ toast }) {
  const [domRows, setDomRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const splitList = (s) => String(s || '').split(/[,，]/).map((x) => x.trim()).filter(Boolean);
  const load = () => aj('GET', '/industry/admin/domains')
    .then((ds) => setDomRows((ds || []).map((d) => ({
      code: d.code || '', name: d.name || '',
      kw: (d.keywords || []).join('，'), col: (d.colleges || []).join('，'), mk: (d.majorKeywords || []).join('，'),
    })))).catch((e) => { setDomRows([]); toast('域配置加载失败：' + e.message); });
  useEffect(() => { load(); }, []);
  const save = async () => {
    setBusy(true);
    try {
      await aj('PUT', '/industry/admin/domains', domRows.map((r) => ({
        code: r.code.trim(), name: r.name.trim(),
        keywords: splitList(r.kw), colleges: splitList(r.col), majorKeywords: splitList(r.mk),
      })));
      toast('域配置已保存'); load();
    } catch (e) { toast('保存失败：' + e.message); }
    setBusy(false);
  };
  const del = async (i) => {
    const r = domRows[i];
    if (!(await confirmDialog({ title: '删除行业域', text: `确认删除「${r.name || r.code}」？该域下已有资讯将不再参与推送匹配（资讯本身保留）。保存后生效。`, okText: '删除', danger: true }))) return;
    setDomRows((prev) => prev.filter((_, j) => j !== i));
  };
  return (<>
    <div style={{ fontSize: 12, color: 'var(--p-t4)', marginBottom: 10 }}>行业域决定资讯归类与「按学院/专业推送」的匹配口径：对口学院填学院编码，专业关键词匹配学生学籍专业名。多项用逗号分隔，保存后全站生效。</div>
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 10 }}>
      <button className="v2-btn ghost" onClick={() => setDomRows((prev) => [...(prev || []), { code: '', name: '', kw: '', col: '', mk: '' }])}>新增域</button>
      <button className="v2-btn" onClick={save} disabled={busy || !domRows}>{busy ? '保存中…' : '保存域配置'}</button>
    </div>
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th style={{ width: 100 }}>域编码</th><th style={{ width: 160 }}>域名称</th><th>检索关键词</th><th style={{ width: 180 }}>对口学院编码</th><th>专业关键词</th><th style={{ width: 60 }}>操作</th></tr></thead>
        <tbody>
          {(domRows || []).map((r, i) => (
            <tr key={i}>
              <td><input className="v2-fm-i" style={{ width: 90 }} value={r.code} onChange={(e) => setDomRows((prev) => prev.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))} placeholder="如 gaoxiao" /></td>
              <td><input className="v2-fm-i" style={{ width: 150 }} value={r.name} onChange={(e) => setDomRows((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="域名称" /></td>
              <td><input className="v2-fm-i" style={{ width: '100%', minWidth: 160 }} value={r.kw} onChange={(e) => setDomRows((prev) => prev.map((x, j) => (j === i ? { ...x, kw: e.target.value } : x)))} placeholder="逗号分隔" /></td>
              <td><input className="v2-fm-i" style={{ width: 170 }} value={r.col} onChange={(e) => setDomRows((prev) => prev.map((x, j) => (j === i ? { ...x, col: e.target.value } : x)))} placeholder="如 zhizao,jiqiren" /></td>
              <td><input className="v2-fm-i" style={{ width: '100%', minWidth: 160 }} value={r.mk} onChange={(e) => setDomRows((prev) => prev.map((x, j) => (j === i ? { ...x, mk: e.target.value } : x)))} placeholder="如 机械,数控,模具" /></td>
              <td><button className="v2-link" onClick={() => del(i)}>删除</button></td>
            </tr>
          ))}
          {domRows && !domRows.length && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无域配置，点「新增域」创建</td></tr>}
          {!domRows && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>加载中…</td></tr>}
        </tbody>
      </table>
    </div>
  </>);
}

export function JobsPage({ toast }) {
  const [tab, setTab] = useState('industry');
  return (<>
    <Head title="数据抓取" sub="定时采集器的运行状态、抓取数据与手动触发（行业动态 / 就业推荐）" />
    <div className="v2-tabs" style={{ marginBottom: 16 }}>
      <div className={'v2-tab' + (tab === 'industry' ? ' on' : '')} onClick={() => setTab('industry')}>行业动态</div>
      <div className={'v2-tab' + (tab === 'employment' ? ' on' : '')} onClick={() => setTab('employment')}>就业推荐</div>
    </div>
    {tab === 'industry' ? <IndustryScrapeTab toast={toast} /> : <EmploymentScrapeTab toast={toast} />}
  </>);
}


/* ================= 敏感词 ================= */
export function SensitivePage({ toast }) {
  const [list, setList] = useState(null);
  const [word, setWord] = useState('');
  const [cat, setCat] = useState('');
  const [test, setTest] = useState('');
  const [testRes, setTestRes] = useState(null);
  const load = () => aj('GET', '/admin/sensitive-words').then(setList).catch((e) => { setList([]); toast('加载失败：' + e.message); });
  useEffect(() => { load(); }, []);
  const add = async () => {
    if (!word.trim()) return toast('请输入敏感词');
    try { await aj('POST', '/admin/sensitive-words', { word: word.trim(), category: cat.trim() || null }); setWord(''); setCat(''); toast('已添加'); load(); }
    catch (e) { toast('添加失败：' + e.message); }
  };
  const toggle = async (s, v) => { try { await aj('PUT', `/admin/sensitive-words/${s.id}`, { enabled: v ? 1 : 0 }); load(); } catch (e) { toast('失败：' + e.message); } };
  const del = async (s) => { if (!(await confirmDialog({ title: '删除敏感词', text: `确认删除「${s.word}」？`, okText: '删除', danger: true }))) return; try { await aj('DELETE', `/admin/sensitive-words/${s.id}`); toast('已删除'); load(); } catch (e) { toast('失败：' + e.message); } };
  const check = async () => { try { setTestRes(await aj('POST', '/admin/sensitive-words/check', { text: test })); } catch (e) { toast('检测失败：' + e.message); } };
  return (<>
    <Head title="敏感词与内容安全" sub={`维护敏感词表 · 共 ${list ? list.length : '—'} 条`} />
    <div className="v2-card" style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="v2-fm-i" style={{ width: 200 }} value={word} onChange={(e) => setWord(e.target.value)} placeholder="敏感词（如：辱骂词）" />
        <input className="v2-fm-i" style={{ width: 140 }} value={cat} onChange={(e) => setCat(e.target.value)} placeholder="分类（可选）" />
        <button className="v2-btn" onClick={add}>添加</button>
      </div>
    </div>
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th>敏感词</th><th>分类</th><th style={{ width: 80 }}>启用</th><th>操作</th></tr></thead>
        <tbody>
          {(list || []).map((s) => (
            <tr key={s.id}>
              <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{s.word}</td>
              <td style={{ color: 'var(--p-t3)' }}>{s.category || '—'}</td>
              <td><Switch on={s.enabled === 1} onChange={(v) => toggle(s, v)} /></td>
              <td><button className="v2-link danger" onClick={() => del(s)}>删除</button></td>
            </tr>
          ))}
          {list && !list.length && <tr><td colSpan={4} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无敏感词</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="v2-card" style={{ marginTop: 14 }}>
      <div className="ct">命中检测</div>
      <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
        <input className="v2-fm-i" style={{ flex: 1, minWidth: 240 }} value={test} onChange={(e) => setTest(e.target.value)} placeholder="输入一段文本，检测是否命中敏感词" />
        <button className="v2-btn ghost" onClick={check}>检测</button>
      </div>
      {testRes && <div className={`v2-notice ${testRes.hit ? 'warn' : 'blue'}`} style={{ marginTop: 12 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name={testRes.hit ? 'warn' : 'check'} size={15} /></span><span>{testRes.hit ? `命中：${(testRes.words || []).join('、')}` : '未命中任何敏感词'}</span></div>}
    </div>
  </>);
}

/* ================= 用量统计 ================= */
export function UsagePage({ toast }) {
  const [ov, setOv] = useState(null);
  useEffect(() => {
    const tk = localStorage.getItem('admin_token') || localStorage.getItem('user_token');
    fetch(`${API}/insight/overview`, { headers: tk ? { Authorization: 'Bearer ' + tk } : {} })
      .then((r) => r.json()).then((j) => setOv(j && j.data ? j.data : null)).catch(() => setOv(null));
  }, []);
  const chat7 = (ov && Array.isArray(ov.chat7d)) ? ov.chat7d : [];
  const total = chat7.reduce((s, x) => s + (x.n || 0), 0);
  const max = Math.max(1, ...chat7.map((x) => x.n || 0));
  return (<>
    <Head title="模型用量统计" sub="平台对话调用量 · 近 7 天" />
    <div className="v2-kpi-row" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 16 }}>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--el-primary)' }} /><div className="lb">近 7 天对话</div><div className="vl">{total.toLocaleString()}</div><div className="cmp">按天累计 · 全平台</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-secondary)' }} /><div className="lb">日均对话</div><div className="vl">{chat7.length ? Math.round(total / chat7.length).toLocaleString() : '—'}</div><div className="cmp">近 7 天平均</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-success)' }} /><div className="lb">峰值日</div><div className="vl">{max.toLocaleString()}</div><div className="cmp">单日最高对话量</div></div>
    </div>
    <div className="v2-card">
      <div className="ct">每日对话量</div>
      <div className="cs">柱高按本组最大值归一</div>
      {chat7.length ? chat7.map((x) => (
        <div key={x.d} className="v2-hbar-row"><span className="v2-hbar-name" style={{ width: 96 }}>{x.d}</span><div className="v2-hbar-track"><div style={{ width: `${((x.n || 0) / max) * 100}%`, background: 'var(--el-primary)' }} /></div><span className="v2-hbar-val">{(x.n || 0).toLocaleString()}</span></div>
      )) : <div className="v2-empty" style={{ padding: '24px 0' }}>暂无对话用量数据</div>}
    </div>
    <TokenUsageTable toast={toast} />
  </>);
}

/* ================= 按人 token 用量（llm_usage_daily 真实记账） ================= */
function TokenUsageTable({ toast }) {
  const dstr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = dstr(new Date());
  const [to, setTo] = useState(today);
  const [from, setFrom] = useState(dstr(new Date(Date.now() - 6 * 864e5)));
  const [q, setQ] = useState('');
  const [roleF, setRoleF] = useState('');
  const [page, setPage] = useState(1);
  const [d, setD] = useState(null);
  const PAGE_SIZE = 20;
  const ROLE_LABELS = { user: '普通用户', college_admin: '学院管理员', leader: '校领导', admin: '平台管理员' };
  const load = () => aj('GET', `/admin/quota/usage?from=${from}&to=${to}&q=${encodeURIComponent(q)}&role=${roleF}&page=${page}&size=${PAGE_SIZE}`)
    .then(setD).catch((e) => { setD({ records: [], total: 0, sum: {} }); toast('加载失败：' + e.message); });
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [from, to, q, roleF, page]);
  const rows = (d && d.records) || [];
  const sum = (d && d.sum) || {};
  return (<>
    <div className="v2-page-head" style={{ marginTop: 24 }}>
      <div><div className="v2-ph-title">按人 token 用量</div><div className="v2-ph-sub">广场 + 工作台对话真实记账（llm_usage_daily）· 含非对话 LLM 调用</div></div>
    </div>
    <div className="v2-filter-bar">
      <span style={{ fontSize: 12.5, color: 'var(--p-t3)' }}>区间</span>
      <input type="date" className="v2-fm-i" style={{ width: 160 }} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
      <span style={{ color: 'var(--p-t4)' }}>~</span>
      <input type="date" className="v2-fm-i" style={{ width: 160 }} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      <input className="v2-search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="搜索工号 / 姓名" style={{ width: 200 }} />
      <Select value={roleF} onChange={(v) => { setRoleF(v); setPage(1); }} options={[{ value: '', label: '全部角色' }, ...Object.entries(ROLE_LABELS).map(([k, v]) => ({ value: k, label: v }))]} />
      <button className="v2-btn" onClick={load}>查询</button>
    </div>
    <div className="v2-kpi-row" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 16 }}>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--el-primary)' }} /><div className="lb">区间 Prompt Tokens</div><div className="vl">{d ? Number(sum.promptTokens || 0).toLocaleString() : '—'}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-secondary)' }} /><div className="lb">区间 Completion Tokens</div><div className="vl">{d ? Number(sum.completionTokens || 0).toLocaleString() : '—'}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-success)' }} /><div className="lb">区间合计 Tokens</div><div className="vl">{d ? Number(sum.totalTokens || 0).toLocaleString() : '—'}</div><div className="cmp">请求 {d ? Number(sum.requests || 0).toLocaleString() : '—'} 次</div></div>
    </div>
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th>用户</th><th>角色</th><th>学院</th><th style={{ textAlign: 'right' }}>Prompt</th><th style={{ textAlign: 'right' }}>Completion</th><th style={{ textAlign: 'right' }}>合计 tokens</th><th style={{ textAlign: 'right' }}>请求数</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.userId}>
              <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{r.nickname || r.username}<span style={{ marginLeft: 6, fontSize: 11.5, color: 'var(--p-t4)', fontFamily: 'ui-monospace,Menlo,monospace' }}>{r.username}</span></td>
              <td>{ROLE_LABELS[r.role] || r.role}</td>
              <td>{r.collegeName || '—'}</td>
              <td className="num" style={{ textAlign: 'right' }}>{Number(r.promptTokens || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right' }}>{Number(r.completionTokens || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>{Number(r.totalTokens || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right', color: 'var(--p-t4)' }}>{Number(r.requests || 0).toLocaleString()}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>该区间暂无 token 用量记录</td></tr>}
        </tbody>
      </table>
      <div className="v2-tbl-foot">
        <span>口径：自然日（MySQL CURDATE()）· 广场网关与工作台同表累加 · 上游不回 usage 时按字符×1.2 估算</span>
        <Pager page={page} total={(d && d.total) || 0} size={PAGE_SIZE} onPage={setPage} />
      </div>
    </div>
  </>);
}

/* ================= 算力·一体机（资源总览 + GPU） ================= */
export function GpuOverviewPage({ toast }) {
  const [ov, setOv] = useState(null);
  const [gpu, setGpu] = useState(null);
  const [trend, setTrend] = useState(null);
  const load = () => {
    aj('GET', '/admin/gpu/overview').then(setOv).catch((e) => { setOv([]); toast('加载失败：' + e.message); });
    aj('GET', '/admin/gpu/hardware').then(setGpu).catch(() => setGpu({ rows: [], collector: false, apps: [] }));
    aj('GET', '/admin/gpu/trend?hours=24').then(setTrend).catch(() => setTrend([]));
  };
  useEffect(() => { load(); }, []);
  const models = ov || [];
  const online = models.filter((m) => m.online).length;
  const sum = (k) => models.reduce((s, m) => s + (m[k] || 0), 0);
  const kvMax = models.reduce((mx, m) => Math.max(mx, m.kv == null ? 0 : m.kv), 0);
  return (<>
    <Head title="一体机" sub="校园智算一体机 · 实时负载（vLLM /metrics）" right={<button className="v2-btn ghost" onClick={load}><Icon name="back" size={14} style={{ transform: 'rotate(180deg)' }} /> 刷新</button>} />
    <div className="v2-kpi-row" style={{ gridTemplateColumns: 'repeat(4,1fr)', marginBottom: 16 }}>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-success)' }} /><div className="lb">在线模型</div><div className="vl">{online}/5</div><div className="cmp">5×NVIDIA L20 · 245 一体机</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--el-primary)' }} /><div className="lb">累计 Prompt Tokens</div><div className="vl">{sum('promptTokens').toLocaleString()}</div><div className="cmp">自容器启动累计</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-secondary)' }} /><div className="lb">累计 Generation Tokens</div><div className="vl">{sum('genTokens').toLocaleString()}</div><div className="cmp">自容器启动累计</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: '#8B5CF6' }} /><div className="lb">累计成功请求</div><div className="vl">{sum('req').toLocaleString()}</div><div className="cmp">峰值 KV-cache {(kvMax * 100).toFixed(1)}%</div></div>
    </div>
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th>模型</th><th>类型</th><th>端口</th><th>状态</th><th style={{ textAlign: 'right' }}>并发</th><th style={{ textAlign: 'right' }}>队列</th><th style={{ textAlign: 'right' }}>KV-cache</th><th style={{ textAlign: 'right' }}>累计 tokens(p/g)</th><th style={{ textAlign: 'right' }}>请求</th></tr></thead>
        <tbody>
          {models.map((m) => (
            <tr key={m.port}>
              <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{m.name}</td>
              <td><span className="v2-tag blue">{m.type}</span></td>
              <td style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12 }}>:{m.port}</td>
              <td>{dot(m.online)}<span style={{ color: m.online ? 'var(--p-success)' : 'var(--p-danger)', fontSize: 12 }}>{m.online ? '在线' : '离线'}</span></td>
              <td className="num" style={{ textAlign: 'right' }}>{m.running == null ? '—' : m.running}</td>
              <td className="num" style={{ textAlign: 'right' }}>{m.waiting == null ? '—' : m.waiting}</td>
              <td className="num" style={{ textAlign: 'right' }}>{m.kv == null ? '—' : (m.kv * 100).toFixed(2) + '%'}</td>
              <td className="num" style={{ textAlign: 'right' }}>{(m.promptTokens || 0).toLocaleString()} / {(m.genTokens || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right' }}>{(m.req || 0).toLocaleString()}</td>
            </tr>
          ))}
          {!models.length && <tr><td colSpan={9} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>加载中…</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="v2-card" style={{ marginTop: 14 }}>
      <div className="ct">GPU 硬件</div>
      {gpu && gpu.collector && gpu.rows && gpu.rows.length ? (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 12, marginTop: 12 }}>
          {gpu.rows.map((g) => {
            const mp = (g.memUsed != null && g.memTotal) ? Math.round(g.memUsed / g.memTotal * 100) : null;
            const uc = g.util == null ? 'var(--p-t4)' : g.util >= 90 ? 'var(--p-danger)' : g.util >= 60 ? 'var(--p-warning)' : 'var(--el-primary)';
            const mc = mp == null ? 'var(--el-primary)' : mp >= 90 ? 'var(--p-danger)' : mp >= 75 ? 'var(--p-warning)' : 'var(--el-primary)';
            return (
              <div key={g.gpuIndex} className="v2-card" style={{ padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: 12, color: 'var(--p-t3)' }}>GPU {g.gpuIndex}</span>
                  <span style={{ fontSize: 11, color: 'var(--p-t4)' }}>{g.name}</span>
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--aink)', marginTop: 6 }}>{g.util == null ? '—' : g.util + '%'}<span style={{ fontSize: 11, fontWeight: 400, color: 'var(--p-t4)', marginLeft: 4 }}>利用率</span></div>
                <div style={{ height: 5, borderRadius: 3, background: '#EDF1F6', overflow: 'hidden', marginTop: 5 }}><div style={{ height: '100%', width: (g.util || 0) + '%', background: uc }} /></div>
                <div style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 8 }}>显存 <b style={{ color: 'var(--aink)' }}>{mp == null ? '—' : mp + '%'}</b>（{g.memUsed != null ? g.memUsed.toLocaleString() : '—'} / {g.memTotal != null ? g.memTotal.toLocaleString() : '—'} MB）</div>
                <div style={{ height: 5, borderRadius: 3, background: '#EDF1F6', overflow: 'hidden', marginTop: 5 }}><div style={{ height: '100%', width: (mp || 0) + '%', background: mc }} /></div>
                <div style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 8 }}>温度 {g.temp == null ? '—' : g.temp + '℃'} · {g.power == null ? '—' : g.power + 'W'}</div>
              </div>
            );
          })}
        </div>
        {(() => {
          const t = trend || [];
          if (t.length < 2) return <div className="v2-empty" style={{ padding: '16px 0', fontSize: 12 }}>历史曲线积累中（每 5 分钟采样）</div>;
          const W = 1000, H = 120, pad = 6, n = t.length;
          const xs = (i) => pad + (W - 2 * pad) * (i / (n - 1));
          const ys = (v) => H - pad - (H - 2 * pad) * (Math.max(0, Math.min(100, v || 0)) / 100);
          const pts = (k) => t.map((d, i) => `${xs(i).toFixed(1)},${ys(Number(d[k])).toFixed(1)}`).join(' ');
          return (
            <div style={{ marginTop: 14 }}>
              <div className="ct" style={{ fontSize: 13, fontWeight: 600, color: 'var(--p-t2)' }}>近 24 小时 GPU 趋势</div>
              <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={120} preserveAspectRatio="none" style={{ display: 'block', marginTop: 8 }}>
                <polyline points={pts('memPct')} fill="none" stroke="var(--p-success)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                <polyline points={pts('util')} fill="none" stroke="var(--el-primary)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
              </svg>
              <div style={{ fontSize: 11, color: 'var(--p-t4)', marginTop: 4 }}><span style={{ color: 'var(--el-primary)' }}>■ 利用率</span>　<span style={{ color: 'var(--p-success)' }}>■ 显存%</span>　（各卡均值）</div>
            </div>
          );
        })()}
        {gpu.apps && gpu.apps.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div className="ct" style={{ fontSize: 13, fontWeight: 600, color: 'var(--p-t2)', marginBottom: 8 }}>GPU 进程占用（实时）· 按卡分组</div>
            <div className="v2-tbl-wrap">
              <table className="v2-table">
                <thead><tr><th>GPU / 模型</th><th>PID</th><th style={{ textAlign: 'right' }}>显存占用</th></tr></thead>
                <tbody>
                  {(gpu.rows || []).map((card) => {
                    const procs = gpu.apps.filter((a) => a.gpuIndex === card.gpuIndex);
                    if (!procs.length) return null;
                    const tot = procs.reduce((s, a) => s + (a.memMB || 0), 0);
                    const mp = card.memTotal ? Math.round(tot / card.memTotal * 100) : null;
                    return (
                      <React.Fragment key={card.gpuIndex}>
                        <tr style={{ background: '#F8FAFD' }}>
                          <td colSpan={3} style={{ fontWeight: 600, color: 'var(--p-t2)' }}>
                            GPU {card.gpuIndex} · {procs.length} 个进程 · 合计 {tot.toLocaleString()} / {card.memTotal != null ? card.memTotal.toLocaleString() : '—'} MB{mp != null ? `（${mp}%）` : ''} · 利用率 {card.util == null ? '—' : card.util + '%'}
                          </td>
                        </tr>
                        {procs.map((a, i) => (
                          <tr key={i}>
                            <td style={{ paddingLeft: 20, color: 'var(--aink)' }}><span style={{ color: 'var(--p-t4)', marginRight: 6 }}>└</span>{a.model || a.container || a.process || '—'}</td>
                            <td style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12 }}>{a.pid}</td>
                            <td className="num" style={{ textAlign: 'right' }}>{(a.memMB || 0).toLocaleString()} MB</td>
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </>) : <div className="v2-empty" style={{ padding: '20px 0' }}>GPU 硬件采集器未接入（二期）· 当前仅 App 层 KV-cache 可见</div>}
    </div>
  </>);
}

/* ================= 算力·模型 ================= */
export function GpuModelsPage({ toast }) {
  const [list, setList] = useState(null);
  const load = () => aj('GET', '/admin/gpu/models').then(setList).catch((e) => { setList([]); toast('加载失败：' + e.message); });
  useEffect(() => { load(); }, []);
  return (<>
    <Head title="一体机模型" sub={`校园智算一体机模型清单 · 共 ${list ? list.length : '—'} 个`} right={<button className="v2-btn ghost" onClick={load}><Icon name="back" size={14} style={{ transform: 'rotate(180deg)' }} /> 刷新</button>} />
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th>模型</th><th>类型</th><th>端口</th><th>状态</th><th style={{ textAlign: 'right' }}>今日 Prompt</th><th style={{ textAlign: 'right' }}>今日 Gen</th><th style={{ textAlign: 'right' }}>今日请求</th><th style={{ textAlign: 'right' }}>KV-cache</th></tr></thead>
        <tbody>
          {(list || []).map((m) => (
            <tr key={m.port}>
              <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{m.name}</td>
              <td><span className="v2-tag blue">{m.type}</span></td>
              <td style={{ fontFamily: 'ui-monospace,Menlo,monospace', fontSize: 12 }}>:{m.port}</td>
              <td>{dot(m.online)}<span style={{ fontSize: 12, color: m.online ? 'var(--p-success)' : 'var(--p-danger)' }}>{m.online ? '在线' : '离线'}</span></td>
              <td className="num" style={{ textAlign: 'right' }}>{(m.todayPrompt || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right' }}>{(m.todayGen || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right' }}>{(m.todayReq || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right' }}>{m.kv == null ? '—' : (m.kv * 100).toFixed(2) + '%'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <div className="v2-notice blue" style={{ marginTop: 14 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>「今日」用量为快照差分（每 5 分钟采样）。模型的展示条目在「模型服务 · 模型管理」维护。</span></div>
  </>);
}

/* ================= 算力·用量 ================= */
export function GpuUsagePage({ toast }) {
  const today = new Date().toISOString().slice(0, 10);
  const [to, setTo] = useState(today);
  const [from, setFrom] = useState(new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10));
  const [d, setD] = useState(null);
  const load = () => aj('GET', `/admin/gpu/usage?from=${from}&to=${to}`).then(setD).catch((e) => { setD({ rows: [] }); toast('加载失败：' + e.message); });
  useEffect(() => { load(); }, []);
  const rows = (d && d.rows) || [];
  return (<>
    <Head title="一体机用量" sub="按模型 × 天的 tokens / 请求（快照差分）" />
    <div className="v2-filter-bar">
      <span style={{ fontSize: 12.5, color: 'var(--p-t3)' }}>区间</span>
      <input type="date" className="v2-fm-i" style={{ width: 160 }} value={from} onChange={(e) => setFrom(e.target.value)} />
      <span style={{ color: 'var(--p-t4)' }}>~</span>
      <input type="date" className="v2-fm-i" style={{ width: 160 }} value={to} onChange={(e) => setTo(e.target.value)} />
      <button className="v2-btn" onClick={load}>查询</button>
    </div>
    <div className="v2-kpi-row" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 16 }}>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--el-primary)' }} /><div className="lb">区间 Prompt Tokens</div><div className="vl">{d ? (d.totalPrompt || 0).toLocaleString() : '—'}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-secondary)' }} /><div className="lb">区间 Generation Tokens</div><div className="vl">{d ? (d.totalGen || 0).toLocaleString() : '—'}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: '#8B5CF6' }} /><div className="lb">区间请求数</div><div className="vl">{d ? (d.totalReq || 0).toLocaleString() : '—'}</div></div>
    </div>
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th>日期</th><th>模型</th><th style={{ textAlign: 'right' }}>Prompt Tokens</th><th style={{ textAlign: 'right' }}>Generation Tokens</th><th style={{ textAlign: 'right' }}>请求数</th><th style={{ textAlign: 'right' }}>采样点</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>{String(r.d || '').slice(0, 10)}</td>
              <td style={{ color: 'var(--aink)' }}>{r.model}</td>
              <td className="num" style={{ textAlign: 'right' }}>{(r.promptTokens || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right' }}>{(r.genTokens || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right' }}>{(r.reqs || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right', color: 'var(--p-t4)' }}>{r.snaps}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无数据（采集器每 5 分钟采样，稍后即有）</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="v2-notice warn" style={{ marginTop: 14 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="warn" size={15} /></span><span>tokens 为 vLLM 累计值的当日差分；若容器当日重启，差分可能偏小。采集中断时段不补零。</span></div>
  </>);
}

/* ================= 算力·调用概览 ================= */
export function GpuLogsPage({ toast }) {
  const [ov, setOv] = useState(null);
  const load = () => aj('GET', '/admin/gpu/overview').then(setOv).catch(() => setOv([]));
  useEffect(() => { load(); }, []);
  const models = ov || [];
  return (<>
    <Head title="调用概览" sub="一体机各模型实时调用快照（聚合）" right={<button className="v2-btn ghost" onClick={load}><Icon name="back" size={14} style={{ transform: 'rotate(180deg)' }} /> 刷新</button>} />
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr><th>模型</th><th>状态</th><th style={{ textAlign: 'right' }}>累计请求</th><th style={{ textAlign: 'right' }}>平均时延</th><th style={{ textAlign: 'right' }}>首Token时延</th><th style={{ textAlign: 'right' }}>当前并发</th><th style={{ textAlign: 'right' }}>排队</th><th style={{ textAlign: 'right' }}>KV-cache</th></tr></thead>
        <tbody>
          {models.map((m) => (
            <tr key={m.port}>
              <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{m.name}</td>
              <td>{dot(m.online)}<span style={{ fontSize: 12, color: m.online ? 'var(--p-success)' : 'var(--p-danger)' }}>{m.online ? '在线' : '离线'}</span></td>
              <td className="num" style={{ textAlign: 'right' }}>{(m.req || 0).toLocaleString()}</td>
              <td className="num" style={{ textAlign: 'right' }}>{m.avgLatencyMs == null ? '—' : m.avgLatencyMs.toLocaleString() + ' ms'}</td>
              <td className="num" style={{ textAlign: 'right' }}>{m.avgTtftMs == null ? '—' : m.avgTtftMs.toLocaleString() + ' ms'}</td>
              <td className="num" style={{ textAlign: 'right' }}>{m.running == null ? '—' : m.running}</td>
              <td className="num" style={{ textAlign: 'right' }}>{m.waiting == null ? '—' : m.waiting}</td>
              <td className="num" style={{ textAlign: 'right' }}>{m.kv == null ? '—' : (m.kv * 100).toFixed(2) + '%'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <div className="v2-notice blue" style={{ marginTop: 14 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>vLLM 仅提供聚合指标，无逐条请求明细。如需「每条请求的模型/智能体/用户/token/耗时」明细，需在平台对话链路加记账（二期）。</span></div>
  </>);
}

/* ================= 制度同步（OA 门户三个栏目 → 知识库） ================= */
const OA_STATE_TAG = {
  pending_review: ['mid', '待确认'], queued: ['blue', '排队中'], processing: ['blue', '处理中'],
  done: ['ok', '已入库'], skipped: ['off', '已跳过'], failed: ['off', '失败'], ignored: ['off', '已忽略'],
};
const OA_RUN_STATUS = { running: ['blue', '运行中'], success: ['ok', '成功'], partial: ['mid', '部分失败'], failed: ['off', '失败'] };
const OA_TRIGGER = { manual: '手动', schedule: '定时', preview: '预演', test: '测试' };
const OA_MODE = { rules: '制度类自动入库、通知类待确认', all: '全部自动入库' };

export function OaSyncPage({ toast }) {
  const [st, setSt] = useState(null);
  const [form, setForm] = useState({ enabled: false, cron: '0 30 2 * * ?', mode: 'rules', username: '', password: '' });
  const [tab, setTab] = useState('docs');
  const [docs, setDocs] = useState(null);
  const [page, setPage] = useState(1);
  const [stateFilter, setStateFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [q, setQ] = useState('');
  const [logs, setLogs] = useState([]);
  const [busy, setBusy] = useState('');
  const [pick, setPick] = useState(null); // { doc, kbId, action }
  const [detailRun, setDetailRun] = useState(null);
  const [testRes, setTestRes] = useState(null);
  const loadedRef = React.useRef(false);
  const timerRef = React.useRef(null);
  const curRef = React.useRef({ tab, page, stateFilter, q });
  curRef.current = { tab, page, stateFilter, q };

  const applyStatus = (s, force) => {
    setSt(s);
    if (s && (force || !loadedRef.current)) {
      loadedRef.current = true;
      setForm({ enabled: !!s.enabled, cron: s.cron || '0 30 2 * * ?', mode: s.mode || 'rules', username: s.username || '', password: '' });
    }
  };
  const loadStatus = () => aj('GET', '/admin/oa-sync/status').then((s) => applyStatus(s, false)).catch((e) => { if (!loadedRef.current) { loadedRef.current = true; toast('加载失败：' + e.message); } });
  const loadDocs = (pg, sf, kw) => {
    const p = pg == null ? curRef.current.page : pg;
    const s = sf == null ? curRef.current.stateFilter : sf;
    const k = kw == null ? curRef.current.q : kw;
    const qs = `page=${p}&size=20&state=${encodeURIComponent(s === 'all' ? '' : s)}&keyword=${encodeURIComponent(k || '')}`;
    return aj('GET', '/admin/oa-sync/docs?' + qs).then((d) => setDocs(d)).catch((e) => { setDocs({ total: 0, items: [] }); toast('文档加载失败：' + e.message); });
  };
  const loadLogs = () => aj('GET', '/admin/oa-sync/logs').then((l) => setLogs(Array.isArray(l) ? l : [])).catch(() => {});
  const reloadAll = () => { loadStatus(); loadDocs(); loadLogs(); };

  useEffect(() => { loadStatus(); loadLogs(); }, []);
  useEffect(() => { if (tab === 'docs') loadDocs(); if (tab === 'runs') loadLogs(); }, [tab, page, stateFilter, q]);
  useEffect(() => {
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      loadStatus();
      if (curRef.current.tab === 'docs') loadDocs();
      if (curRef.current.tab === 'runs') loadLogs();
    }, 6000);
    return () => clearInterval(timerRef.current);
  }, []);

  const saveCfg = async () => {
    setBusy('save');
    try {
      const body = { enabled: !!form.enabled, cron: (form.cron || '').trim(), mode: form.mode, username: (form.username || '').trim() };
      if (form.password) body.password = form.password;
      const s = await aj('POST', '/admin/oa-sync/config', body);
      applyStatus(s, true);
      toast('同步设置已保存');
    } catch (e) { toast('保存失败：' + e.message); }
    finally { setBusy(''); }
  };
  const testConn = async () => {
    setBusy('test'); setTestRes(null);
    try {
      const r = await aj('POST', '/admin/oa-sync/test', {});
      setTestRes(r);
      toast(r.ok ? '连接测试成功' : ('连接失败：' + r.message));
    } catch (e) { toast('测试失败：' + e.message); }
    finally { setBusy(''); }
  };
  const preview = async () => {
    setBusy('preview');
    try {
      const r = await aj('POST', '/admin/oa-sync/preview', {});
      setDetailRun({ ...r.run, detail: r.detail || [] });
      toast(r.run && r.run.summary ? r.run.summary : '预演完成');
      reloadAll();
    } catch (e) { toast('预演失败：' + e.message); }
    finally { setBusy(''); }
  };
  const runNow = async () => {
    if (!(await confirmDialog({ title: '立即同步 OA 制度', text: '将抓取三个栏目 2026 年的全部 PDF，比对后自动入库或生成待确认项；知识块/问答生成在后台继续执行。确定开始？', okText: '开始同步' }))) return;
    setBusy('run');
    try {
      const r = await aj('POST', '/admin/oa-sync/run', {});
      toast(r.message || '已启动同步');
      setTab('runs'); loadLogs(); loadStatus();
    } catch (e) { toast('启动失败：' + e.message); }
    finally { setBusy(''); }
  };
  const pickKb = (doc, action) => {
    const def = doc.manualKbId || doc.classifyKbId || (doc.kbId) || 19;
    setPick({ doc, kbId: def, action });
  };
  const submitPick = async () => {
    if (!pick) return;
    setBusy('doc');
    try {
      const path = pick.action === 'reclassify' ? `/admin/oa-sync/docs/${pick.doc.id}/reclassify` : `/admin/oa-sync/docs/${pick.doc.id}/confirm`;
      const r = await aj('POST', path, { kbId: pick.kbId });
      toast(r.message || '已提交入库');
      setPick(null); reloadAll();
    } catch (e) { toast('操作失败：' + e.message); }
    finally { setBusy(''); }
  };
  const doIgnore = async (doc) => {
    if (!(await confirmDialog({ title: '忽略文档', text: `确认忽略「${doc.title || doc.docId}」？后续同步不再提示待确认。`, okText: '忽略' }))) return;
    try { await aj('POST', `/admin/oa-sync/docs/${doc.id}/ignore`, {}); toast('已忽略'); reloadAll(); }
    catch (e) { toast('操作失败：' + e.message); }
  };
  const doRetry = async (doc) => {
    setBusy('doc:' + doc.id);
    try { const r = await aj('POST', `/admin/oa-sync/docs/${doc.id}/retry`, {}); toast(r.message || '已重试'); reloadAll(); }
    catch (e) { toast('重试失败：' + e.message); }
    finally { setBusy(''); }
  };
  const openRun = async (r) => {
    try { const d = await aj('GET', `/admin/oa-sync/logs/${r.id}`); setDetailRun(d); }
    catch (e) { toast('加载明细失败：' + e.message); }
  };

  const kbOpts = (st && st.kbs ? st.kbs : []).map((k) => ({ value: k.id, label: `${k.name}（${k.id}）` }));
  const c = (st && st.counts) || {};
  const active = (c.queued || 0) + (c.processing || 0);
  const stTag = (s) => {
    const t = OA_STATE_TAG[s] || ['off', s || '未知'];
    return <span className={`v2-tag ${t[0]}`}>{t[1]}</span>;
  };
  const runTag = (s) => {
    const t = OA_RUN_STATUS[s] || ['off', s || '未知'];
    return <span className={`v2-tag ${t[0]}`}>{t[1]}</span>;
  };
  const srcName = { 31: '校级发文', 33: '部门发文/规章制度', 7: '校级规章制度' };

  return (<>
    <Head title="制度同步" sub="OA 门户 · 校级发文 / 部门发文/规章制度 / 校级规章制度 2026 年全量 PDF 自动比对、分类并入库"
      right={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="v2-btn ghost" disabled={!!busy} onClick={testConn}>{busy === 'test' ? '测试中…' : '测试连接'}</button>
        <button className="v2-btn ghost" disabled={!!busy || (st && st.running)} onClick={preview}>{busy === 'preview' ? '预演中…' : '预演（不入库）'}</button>
        <button className="v2-btn" disabled={!!busy || (st && st.running)} onClick={runNow}>{busy === 'run' ? '启动中…' : (st && st.running ? '同步运行中…' : '立即同步')}</button>
      </div>} />

    {st && !st.hasPassword && (
      <div className="v2-notice warn" style={{ marginBottom: 14 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>尚未配置 OA 同步账号（后台加密保存，不在页面回显）。请到「同步设置」填写并保存后，再测试连接 / 预演 / 同步。</span></div>
    )}
    {st && st.running && (
      <div className="v2-notice blue" style={{ marginBottom: 14 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>同步任务正在执行，页面每 6 秒自动刷新；已入库文件的知识块/问答/向量由后台流水线继续生成。</span></div>
    )}
    {testRes && (
      <div className={`v2-notice ${testRes.ok ? 'blue' : 'warn'}`} style={{ marginBottom: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
        <span>
          {testRes.ok ? '连接正常：' : '连接失败：'}{testRes.message}
          {testRes.ok && testRes.categories && testRes.categories.length > 0 && (
            <span style={{ marginLeft: 8 }}>
              {testRes.categories.map((x) => `${x.name} 共 ${x.total} 条（PDF ${x.pdfCount} / 非PDF ${x.nonPdfCount}）`).join('；')}
            </span>
          )}
        </span>
      </div>
    )}

    <div className="v2-kpi-row" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 16 }}>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-success)' }} /><div className="lb">已入库</div><div className="vl">{fmt(c.done || 0)}</div><div className="cmp">已完成处理并关联 kb_file</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-warning, #b45309)' }} /><div className="lb">待确认</div><div className="vl">{fmt(c.pending_review || 0)}</div><div className="cmp">非制度类或规则未命中，待人工确认</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--el-primary)' }} /><div className="lb">处理中</div><div className="vl">{fmt(active)}</div><div className="cmp">排队 + 生成问答/向量中</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-danger)' }} /><div className="lb">失败 / 已跳过 / 已忽略</div><div className="vl">{fmt((c.failed || 0) + (c.skipped || 0) + (c.ignored || 0))}</div><div className="cmp">失败 {fmt(c.failed || 0)} · 跳过 {fmt(c.skipped || 0)} · 忽略 {fmt(c.ignored || 0)}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-secondary)' }} /><div className="lb">上次同步</div><div className="vl" style={{ fontSize: 18 }}>{st && st.lastRun && st.lastRun.finishedAt ? st.lastRun.finishedAt : '—'}</div><div className="cmp">{st && st.lastRun ? `${OA_TRIGGER[st.lastRun.triggerType] || st.lastRun.triggerType} · ${st.lastRun.mode === 'preview' ? '预演' : '同步'} · ${OA_RUN_STATUS[st.lastRun.status] ? OA_RUN_STATUS[st.lastRun.status][1] : st.lastRun.status}` : '尚未运行'}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: '#8B5CF6' }} /><div className="lb">下次自动同步</div><div className="vl" style={{ fontSize: 18 }}>{st && st.enabled ? (st.nextRunAt || '—') : '未开启'}</div><div className="cmp">{st && st.enabled ? ('cron ' + st.cron) : '开启开关并保存后生效'}</div></div>
    </div>

    <div className="v2-tabs" style={{ marginBottom: 14 }}>
      <button className={'v2-tab' + (tab === 'docs' ? ' on' : '')} onClick={() => setTab('docs')}>文档台账{docs ? `（${fmt(docs.total)}）` : ''}</button>
      <button className={'v2-tab' + (tab === 'runs' ? ' on' : '')} onClick={() => setTab('runs')}>运行记录</button>
      <button className={'v2-tab' + (tab === 'settings' ? ' on' : '')} onClick={() => setTab('settings')}>同步设置</button>
    </div>

    {tab === 'docs' && (
      <>
        <div className="v2-filter-bar" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Select value={stateFilter} onChange={(v) => { setPage(1); setStateFilter(v); }} style={{ width: 140 }}
            options={[['all', '全部状态'], ['pending_review', '待确认'], ['done', '已入库'], ['active', '处理中'], ['failed', '失败'], ['skipped', '已跳过'], ['ignored', '已忽略']]} />
          <input className="v2-search" value={keyword} onChange={(e) => setKeyword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { setPage(1); setQ(keyword); } }} placeholder="搜索 标题 / 文号 / docid" style={{ width: 240 }} />
          <button className="v2-btn ghost" onClick={() => { setPage(1); setQ(keyword); loadDocs(1, stateFilter, keyword); }}>搜索</button>
          {(keyword || q) && <button className="v2-btn ghost" onClick={() => { setKeyword(''); setQ(''); setPage(1); loadDocs(1, stateFilter, ''); }}>清空</button>}
        </div>
        <div className="v2-tbl-wrap">
          <table className="v2-table">
            <thead><tr><th style={{ minWidth: 300 }}>文档</th><th>来源栏目</th><th>发布日期</th><th>自动分类</th><th>状态</th><th>知识库 / 进度</th><th>操作</th></tr></thead>
            <tbody>
              {docs && docs.items && docs.items.map((d) => {
                const on = d.state === 'queued' || d.state === 'processing';
                return (
                  <tr key={d.id}>
                    <td>
                      <div className="oa-doc-title" style={{ color: 'var(--aink)', fontWeight: 500 }}>{d.title || '(无标题)'}</div>
                      <div className="oa-doc-sub" style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 2 }}>docid {d.docId}{d.releaseTime ? ` · ${d.releaseTime}` : ''}{d.sizeBytes ? ` · ${fmtSize(d.sizeBytes)}` : ''}</div>
                      {d.errorMsg && <div className="oa-doc-sub" style={{ fontSize: 11.5, color: 'var(--p-danger)', marginTop: 2 }}>{d.errorMsg}</div>}
                    </td>
                    <td>{d.sourceName || srcName[d.categoryId] || d.categoryId}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{d.releaseTime || '—'}</td>
                    <td>
                      {d.classifyLabel ? <span className="v2-tag blue">{d.classifyLabel}</span> : <span style={{ color: 'var(--p-t4)' }}>未分类</span>}
                      {d.classifyScore != null && <span style={{ fontSize: 11.5, color: 'var(--p-t4)', marginLeft: 6 }}>{d.classifyScore}分{d.classifyMethod === 'llm' ? ' · 大模型' : ''}</span>}
                      {d.classifyBasis && <div className="oa-basis-clamp" style={{ fontSize: 11, color: 'var(--p-t4)', marginTop: 2 }}>{d.classifyBasis}</div>}
                    </td>
                    <td>{stTag(d.state)}</td>
                    <td>
                      {d.kbName ? <a className="v2-link oa-kb-name" href={'#/kb/' + d.kbId}>{d.kbName}</a> : <span style={{ color: 'var(--p-t4)' }}>—</span>}
                      {d.kbFileId && <div className="oa-kb-progress" style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 2 }}>
                        {d.fileStatus === 'done' ? `知识块 ${fmt(d.chunkCount)} · 问答 ${fmt(d.qaCount)}` : (d.fileStatus === 'failed' ? ('流水线失败：' + (d.fileError || '')) : (d.fileStage || d.fileStatus || '待处理'))}
                      </div>}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {d.state === 'pending_review' && <button className="v2-link" disabled={!!busy} onClick={() => pickKb(d, 'confirm')}>确认入库</button>}
                      {d.state === 'failed' && <button className="v2-link" disabled={!!busy} onClick={() => doRetry(d)}>{busy === 'doc:' + d.id ? '重试中…' : '重试'}</button>}
                      {d.state === 'skipped' && <button className="v2-link" disabled={!!busy} onClick={() => doRetry(d)}>重试</button>}
                      {d.state === 'done' && <button className="v2-link" disabled={!!busy || on} onClick={() => pickKb(d, 'reclassify')}>调整分类</button>}
                      {d.state === 'ignored' && <button className="v2-link" disabled={!!busy} onClick={() => pickKb(d, 'confirm')}>重新入库</button>}
                      {(d.state === 'pending_review' || d.state === 'failed' || d.state === 'skipped' || d.state === 'ignored') && <button className="v2-link danger" disabled={!!busy} onClick={() => doIgnore(d)}>忽略</button>}
                      {on && <span style={{ color: 'var(--p-t4)', fontSize: 12 }}>处理中…</span>}
                    </td>
                  </tr>
                );
              })}
              {docs && (!docs.items || !docs.items.length) && <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无记录（可先点右上角「预演」或「立即同步」）</td></tr>}
              {!docs && <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>加载中…</td></tr>}
            </tbody>
          </table>
        </div>
        {docs && docs.total > 20 && <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}><Pager page={page} total={docs.total} size={20} onPage={(p) => setPage(p)} /></div>}
      </>
    )}

    {tab === 'runs' && (
      <>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
          <button className="v2-btn ghost" onClick={loadLogs}>刷新记录</button>
        </div>
        <div className="v2-tbl-wrap">
          <table className="v2-table">
            <thead><tr><th>开始时间</th><th>触发</th><th>类型</th><th>状态</th><th style={{ textAlign: 'right' }}>扫描</th><th style={{ textAlign: 'right' }}>新增/更新</th><th style={{ textAlign: 'right' }}>入库</th><th style={{ textAlign: 'right' }}>待确认</th><th style={{ textAlign: 'right' }}>跳过/无变化/失败</th><th>摘要</th><th>操作</th></tr></thead>
            <tbody>
              {logs.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.startedAt || '—'}<div style={{ fontSize: 11.5, color: 'var(--p-t4)' }}>{r.finishedAt ? ('结束 ' + r.finishedAt) : ''}</div></td>
                  <td>{OA_TRIGGER[r.triggerType] || r.triggerType}</td>
                  <td>{r.mode === 'preview' ? '预演' : '同步'}</td>
                  <td>{runTag(r.status)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(r.totalCount)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(r.newCount)} / {fmt(r.updatedCount)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(r.admittedCount)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(r.pendingCount)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(r.skippedCount)} / {fmt(r.unchangedCount)} / {fmt(r.failedCount)}</td>
                  <td style={{ fontSize: 12 }}><div className="oa-summary-clamp">{r.summary || '—'}</div></td>
                  <td><button className="v2-link" onClick={() => openRun(r)}>明细</button></td>
                </tr>
              ))}
              {!logs.length && <tr><td colSpan={11} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无运行记录</td></tr>}
            </tbody>
          </table>
        </div>
      </>
    )}

    {tab === 'settings' && (
      <div className="v2-card">
        <div className="ct">同步设置</div>
        <div className="cs">改动保存后立即生效；定时任务由后端进程内调度，无需服务器 crontab。</div>
        <div style={{ marginTop: 14, maxWidth: 680 }}>
          <div className="v2-fm-row"><label>启用定时同步</label><Switch on={form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} /><span style={{ fontSize: 11.5, color: 'var(--p-t4)', marginLeft: 10 }}>{st && st.enabled ? ('下次：' + (st.nextRunAt || '—')) : '当前未开启'}</span></div>
          <div className="v2-fm-row"><label>Cron 表达式</label><input className="v2-fm-i" value={form.cron} onChange={(e) => setForm({ ...form, cron: e.target.value })} placeholder="0 30 2 * * ?" style={{ maxWidth: 260 }} /><span style={{ fontSize: 11.5, color: 'var(--p-t4)', marginLeft: 10 }}>Spring 6 段 cron，默认每天 02:30（北京时间）</span></div>
          <div className="v2-fm-row"><label>入库口径</label>
            <Select value={form.mode} onChange={(v) => setForm({ ...form, mode: v })} style={{ width: 320 }} options={[['rules', '制度类自动入库、通知类待确认（默认）'], ['all', '全部自动入库']]} />
          </div>
          <div className="v2-fm-row"><label>OA 工号</label><input className="v2-fm-i" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="用于登录 OA 抓取公开制度文档的账号" style={{ maxWidth: 320 }} autoComplete="off" /></div>
          <div className="v2-fm-row"><label>OA 密码</label><input className="v2-fm-i" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={st && st.hasPassword ? '已配置（加密保存），留空不修改' : '请输入 OA 密码'} style={{ maxWidth: 320 }} autoComplete="new-password" /><span style={{ fontSize: 11.5, color: 'var(--p-t4)', marginLeft: 10 }}>{st && st.hasPassword ? '已配置' : '未配置'} · 仅密文落库，接口不回显</span></div>
          <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
            <button className="v2-btn" disabled={!!busy} onClick={saveCfg}>{busy === 'save' ? '保存中…' : '保存设置'}</button>
            <button className="v2-btn ghost" disabled={!!busy} onClick={testConn}>{busy === 'test' ? '测试中…' : '测试连接'}</button>
          </div>
        </div>
        <div className="v2-notice blue" style={{ marginTop: 18 }}>
          <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
          <span>
            抓取范围：OA 门户「校级发文（31）」「部门发文/规章制度（33）」「校级规章制度（7）」三个栏目 2026 年的全部 PDF 文件（按全量查询分页拉取，不再受单次 50 条限制）。部门文件中的 DOC/DOCX 会跳过并在预演明细中体现。
            同名与去重规则：按 OA 文档标识（栏目+docid）跟踪版本；正文 SHA-256 相同跳过；知识库已有同名文档时不再跳过，按发布日期/更新时间以最新一版覆盖旧版（旧版记录标记为被最新文档覆盖；同名多份 OA 文档只保留最新一版）。分类规则：命中制度关键词按现有 9 个制度库归类，弱命中且自动入库时调大模型结合正文兜底；非制度类（通知/公示等）进入「待确认」人工决定。
          </span>
        </div>
      </div>
    )}

    {pick && (
      <Modal title={pick.action === 'reclassify' ? '调整分类 / 重新入库' : '确认入库'} width={560} onClose={() => setPick(null)}
        footer={<><button className="v2-btn ghost" onClick={() => setPick(null)}>取消</button><button className="v2-btn" disabled={busy === 'doc'} onClick={submitPick}>{busy === 'doc' ? '提交中…' : (pick.action === 'reclassify' ? '确认调整' : '确认入库')}</button></>}>
        <div className="oa-modal-doc-title" style={{ color: 'var(--aink)', fontWeight: 500, marginBottom: 6 }}>{pick.doc.title}</div>
        <div style={{ fontSize: 12, color: 'var(--p-t4)', marginBottom: 12 }}>docid {pick.doc.docId} · 自动分类：{pick.doc.classifyLabel || '未分类'}{pick.doc.classifyScore != null ? `（${pick.doc.classifyScore} 分）` : ''}</div>
        <div className="v2-fm-row"><label>目标知识库</label><Select value={pick.kbId} onChange={(v) => setPick({ ...pick, kbId: v })} style={{ width: 320 }} options={kbOpts} /></div>
        <div className="v2-notice blue" style={{ marginTop: 8 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>{pick.action === 'reclassify' ? '调整后会把该文档迁移到新知识库并从 OA 重新拉取最新正文重建知识块/问答/向量。' : '确认后会从 OA 拉取最新正文入库，并自动重建知识块与问答。'}</span></div>
      </Modal>
    )}

    {detailRun && (
      <Modal title={`运行明细 #${detailRun.id || ''} · ${detailRun.mode === 'preview' ? '预演' : '同步'}`} width={980} onClose={() => setDetailRun(null)}
        footer={<button className="v2-btn ghost" onClick={() => setDetailRun(null)}>关闭</button>}>
        <div className="v2-notice blue" style={{ marginBottom: 12 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>{detailRun.summary || '—'}</span></div>
        <div className="v2-tbl-wrap" style={{ maxHeight: 460, overflow: 'auto' }}>
          <table className="v2-table">
            <thead><tr><th>栏目</th><th>文档</th><th>日期</th><th>自动分类</th><th>动作</th><th>状态</th></tr></thead>
            <tbody>
              {(detailRun.detail || []).map((x, i) => (
                <tr key={i}>
                  <td style={{ whiteSpace: 'nowrap' }}>{x.sourceName || srcName[x.categoryId] || x.categoryId || '—'}</td>
                  <td className="oa-run-doc"><div className="oa-run-doc-title">{x.title || '—'}{x.docId ? <span style={{ color: 'var(--p-t4)', fontSize: 11.5 }}> · {x.docId}</span> : null}</div>{x.error ? <div className="oa-run-doc-title" style={{ color: 'var(--p-danger)', fontSize: 11.5 }}>{x.error}</div> : null}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{x.releaseTime || '—'}</td>
                  <td>{x.classifyLabel ? <span className="v2-tag blue">{x.classifyLabel}{x.classifyScore != null ? ` ${x.classifyScore}` : ''}</span> : '—'}</td>
                  <td>{x.action || '—'}</td>
                  <td>{x.state ? stTag(x.state) : '—'}</td>
                </tr>
              ))}
              {(!detailRun.detail || !detailRun.detail.length) && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: 'var(--p-t4)' }}>无明细</td></tr>}
            </tbody>
          </table>
        </div>
      </Modal>
    )}
  </>);
}

/* ================= 内容同步（门户新闻 / 校内通知 2026 → 知识助手） ================= */
const CS_STATE_TAG = { done: ['ok', '已入库'], failed: ['off', '失败'] };
const CS_RUN_STATUS = { running: ['blue', '运行中'], success: ['ok', '成功'], partial: ['mid', '部分失败'], failed: ['off', '失败'] };
const CS_TRIGGER = { manual: '手动', schedule: '定时', preview: '预演' };
const CS_JOB = { all: '全部来源', news: '门户新闻', notice: '校内通知' };

export function ContentSyncPage({ toast }) {
  const [st, setSt] = useState(null);
  const [form, setForm] = useState({ enabled: false, cron: '0 0 3 * * ?', year: '2026', sources: ['news', 'notice'] });
  const [tab, setTab] = useState('docs');
  const [docs, setDocs] = useState(null);
  const [page, setPage] = useState(1);
  const [jobFilter, setJobFilter] = useState('all');
  const [stateFilter, setStateFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [q, setQ] = useState('');
  const [logs, setLogs] = useState([]);
  const [busy, setBusy] = useState('');
  const [testRes, setTestRes] = useState(null);
  const [detailRun, setDetailRun] = useState(null);
  const loadedRef = React.useRef(false);
  const timerRef = React.useRef(null);
  const curRef = React.useRef({ tab, page, jobFilter, stateFilter, q });
  curRef.current = { tab, page, jobFilter, stateFilter, q };

  const applyStatus = (s, force) => {
    setSt(s);
    if (s && (force || !loadedRef.current)) {
      loadedRef.current = true;
      setForm({ enabled: !!s.enabled, cron: s.cron || '0 0 3 * * ?', year: s.year || '2026', sources: Array.isArray(s.sources) && s.sources.length ? s.sources : ['news', 'notice'] });
    }
  };
  const loadStatus = () => aj('GET', '/admin/content-sync/status').then((s) => applyStatus(s, false)).catch((e) => { if (!loadedRef.current) { loadedRef.current = true; toast('加载失败：' + e.message); } });
  const loadDocs = (pg, jf, sf, kw) => {
    const p = pg == null ? curRef.current.page : pg;
    const j = jf == null ? curRef.current.jobFilter : jf;
    const s = sf == null ? curRef.current.stateFilter : sf;
    const k = kw == null ? curRef.current.q : kw;
    const qs = `page=${p}&size=20&job=${encodeURIComponent(j === 'all' ? '' : j)}&state=${encodeURIComponent(s === 'all' ? '' : s)}&keyword=${encodeURIComponent(k || '')}`;
    return aj('GET', '/admin/content-sync/docs?' + qs).then((d) => setDocs(d)).catch((e) => { setDocs({ total: 0, records: [] }); toast('台账加载失败：' + e.message); });
  };
  const loadLogs = () => aj('GET', '/admin/content-sync/logs').then((l) => setLogs(Array.isArray(l) ? l : [])).catch(() => {});
  const reloadAll = () => { loadStatus(); loadDocs(); loadLogs(); };

  useEffect(() => { loadStatus(); loadLogs(); }, []);
  useEffect(() => { if (tab === 'docs') loadDocs(); if (tab === 'runs') loadLogs(); }, [tab, page, jobFilter, stateFilter, q]);
  useEffect(() => {
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      loadStatus();
      if (curRef.current.tab === 'docs') loadDocs();
      if (curRef.current.tab === 'runs') loadLogs();
    }, 6000);
    return () => clearInterval(timerRef.current);
  }, []);

  const saveCfg = async () => {
    setBusy('save');
    try {
      const body = { enabled: !!form.enabled, cron: (form.cron || '').trim(), year: (form.year || '').trim(), sources: form.sources };
      const s = await aj('POST', '/admin/content-sync/config', body);
      applyStatus(s, true);
      toast('同步设置已保存');
    } catch (e) { toast('保存失败：' + e.message); }
    finally { setBusy(''); }
  };
  const testConn = async () => {
    setBusy('test'); setTestRes(null);
    try {
      const r = await aj('POST', '/admin/content-sync/test', {});
      setTestRes(r);
      toast(r.ok ? '数据源连接成功' : ('连接失败：' + r.message));
    } catch (e) { toast('测试失败：' + e.message); }
    finally { setBusy(''); }
  };
  const preview = async () => {
    setBusy('preview');
    try {
      const r = await aj('POST', '/admin/content-sync/preview', { job: 'all' });
      toast(r.summary || '预演完成');
      try {
        const d = r && r.id ? await aj('GET', '/admin/content-sync/logs/' + r.id) : null;
        setDetailRun(d ? { ...d.run, details: d.details || [] } : { ...r, details: [] });
      } catch (e2) { setDetailRun({ ...r, details: [] }); }
      reloadAll();
    } catch (e) { toast('预演失败：' + e.message); }
    finally { setBusy(''); }
  };
  const runNow = async () => {
    if (!(await confirmDialog({ title: '立即同步内容', text: '将从数据中台增量同步 2026 年门户新闻与校内通知到知识库，并挂载到「知识助手」。首次同步校内通知需向量化约 1600 条，可能需要几分钟；期间可离开页面，稍后回来查看进度。确定开始？', okText: '开始同步' }))) return;
    setBusy('run');
    try {
      const r = await aj('POST', '/admin/content-sync/run', { job: 'all' });
      toast(r.message || '已启动同步');
      setTab('runs'); loadLogs(); loadStatus();
    } catch (e) { toast('启动失败：' + e.message); }
    finally { setBusy(''); }
  };
  const openRun = async (r) => {
    try {
      const d = await aj('GET', '/admin/content-sync/logs/' + r.id);
      setDetailRun({ ...d.run, details: d.details || [] });
    } catch (e) { toast('加载明细失败：' + e.message); }
  };
  const toggleSource = (key) => {
    const cur = form.sources || [];
    const next = cur.includes(key) ? cur.filter((x) => x !== key) : [...cur, key];
    setForm({ ...form, sources: next });
  };

  const c = (st && st.counts) || {};
  const cn = c.news || { total: 0, done: 0, failed: 0 };
  const ct = c.notice || { total: 0, done: 0, failed: 0 };
  const nk = (st && st.newsKb) || {};
  const tk = (st && st.noticeKb) || {};
  const ag = (st && st.agent) || {};
  const jobTag = (j) => <span className={'v2-tag ' + (j === 'news' ? 'blue' : 'mid')}>{CS_JOB[j] || j}</span>;
  const stTag = (s) => { const t = CS_STATE_TAG[s] || ['off', s || '未知']; return <span className={'v2-tag ' + t[0]}>{t[1]}</span>; };
  const runTag = (s) => { const t = CS_RUN_STATUS[s] || ['off', s || '未知']; return <span className={'v2-tag ' + t[0]}>{t[1]}</span>; };

  return (<>
    <Head title="内容同步" sub={`数据中台 · 门户新闻 / 校内通知（${(st && st.year) || '2026'} 年）定时入库到知识库并挂载知识助手`}
      right={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="v2-btn ghost" disabled={!!busy} onClick={testConn}>{busy === 'test' ? '测试中…' : '测试数据源'}</button>
        <button className="v2-btn ghost" disabled={!!busy || (st && st.running)} onClick={preview}>{busy === 'preview' ? '预演中…' : '预演（不入库）'}</button>
        <button className="v2-btn" disabled={!!busy || (st && st.running)} onClick={runNow}>{busy === 'run' ? '启动中…' : (st && st.running ? '同步运行中…' : '立即同步')}</button>
      </div>} />

    {st && st.running && (
      <div className="v2-notice blue" style={{ marginBottom: 14 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>同步任务正在执行，页面每 6 秒自动刷新；首次同步校内通知需逐条生成向量，请耐心等待。</span></div>
    )}
    {testRes && (
      <div className={`v2-notice ${testRes.ok ? 'blue' : 'warn'}`} style={{ marginBottom: 14 }}>
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
        <span>{testRes.ok ? '数据源正常：' : '连接失败：'}{testRes.message}{testRes.costMs != null ? `（${testRes.costMs} ms）` : ''}</span>
      </div>
    )}
    {st && !tk.exists && (
      <div className="v2-notice blue" style={{ marginBottom: 14 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>校内通知知识库尚未创建：首次执行同步时会自动创建「{tk.name || ('校内通知库（' + (st.year || '2026') + '）')}」并写入知识块。</span></div>
    )}
    {st && ag.id && (!ag.newsBound || !ag.noticeBound) && (
      <div className="v2-notice warn" style={{ marginBottom: 14 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>「{ag.name || '知识助手'}」（#{ag.id}）尚未绑定全部内容库：同步完成后会自动绑定新闻库与通知库；也可稍后在智能体管理中确认。</span></div>
    )}

    <div className="v2-kpi-row" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 16 }}>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-success)' }} /><div className="lb">门户新闻已入库</div><div className="vl">{fmt(nk.exists ? nk.fileCount : cn.done)}</div><div className="cmp">{nk.name || '校园新闻库'}（#{nk.id || '—'}）· 失败 {fmt(cn.failed)}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--el-primary)' }} /><div className="lb">校内通知已入库</div><div className="vl">{fmt(tk.exists ? tk.fileCount : ct.done)}</div><div className="cmp">{tk.name || '校内通知库'}（#{tk.id || '—'}）· 失败 {fmt(ct.failed)}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-danger)' }} /><div className="lb">失败 / 待重试</div><div className="vl">{fmt((cn.failed || 0) + (ct.failed || 0))}</div><div className="cmp">新闻 {fmt(cn.failed)} · 通知 {fmt(ct.failed)}（下次同步自动重试）</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-secondary)' }} /><div className="lb">上次同步</div><div className="vl" style={{ fontSize: 18 }}>{st && st.lastRun && st.lastRun.finishedAt ? st.lastRun.finishedAt : '—'}</div><div className="cmp">{st && st.lastRun ? `${CS_TRIGGER[st.lastRun.triggerType] || st.lastRun.triggerType} · ${st.lastRun.mode === 'preview' ? '预演' : '同步'} · ${CS_RUN_STATUS[st.lastRun.status] ? CS_RUN_STATUS[st.lastRun.status][1] : st.lastRun.status}` : '尚未运行'}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: '#8B5CF6' }} /><div className="lb">下次自动同步</div><div className="vl" style={{ fontSize: 18 }}>{st && st.enabled ? (st.nextRunAt || '—') : '未开启'}</div><div className="cmp">{st && st.enabled ? ('cron ' + st.cron) : '开启开关并保存后生效'}</div></div>
      <div className="v2-kpi"><span className="bar" style={{ background: 'var(--p-success)' }} /><div className="lb">知识助手挂载</div><div className="vl" style={{ fontSize: 18 }}>{st ? (ag.newsBound && ag.noticeBound ? '已挂载' : '待挂载') : '—'}</div><div className="cmp">{ag.name || '知识助手'}（#{ag.id || '—'}）· 新闻 {ag.newsBound ? '✓' : '待绑'} / 通知 {ag.noticeBound ? '✓' : '待绑'}</div></div>
    </div>

    <div className="v2-tabs" style={{ marginBottom: 14 }}>
      <button className={'v2-tab' + (tab === 'docs' ? ' on' : '')} onClick={() => setTab('docs')}>同步台账{docs ? `（${fmt(docs.total)}）` : ''}</button>
      <button className={'v2-tab' + (tab === 'runs' ? ' on' : '')} onClick={() => setTab('runs')}>运行记录</button>
      <button className={'v2-tab' + (tab === 'settings' ? ' on' : '')} onClick={() => setTab('settings')}>同步设置</button>
    </div>

    {tab === 'docs' && (
      <>
        <div className="v2-filter-bar" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Select value={jobFilter} onChange={(v) => { setPage(1); setJobFilter(v); }} style={{ width: 130 }}
            options={[['all', '全部来源'], ['news', '门户新闻'], ['notice', '校内通知']]} />
          <Select value={stateFilter} onChange={(v) => { setPage(1); setStateFilter(v); }} style={{ width: 130 }}
            options={[['all', '全部状态'], ['done', '已入库'], ['failed', '失败']]} />
          <input className="v2-search" value={keyword} onChange={(e) => setKeyword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { setPage(1); setQ(keyword); } }} placeholder="搜索标题关键字" style={{ width: 240 }} />
          <button className="v2-btn ghost" onClick={() => { setPage(1); setQ(keyword); loadDocs(1, jobFilter, stateFilter, keyword); }}>搜索</button>
          {(keyword || q) && <button className="v2-btn ghost" onClick={() => { setKeyword(''); setQ(''); setPage(1); loadDocs(1, jobFilter, stateFilter, ''); }}>清空</button>}
        </div>
        <div className="v2-tbl-wrap">
          <table className="v2-table">
            <thead><tr><th style={{ minWidth: 320 }}>标题</th><th>来源</th><th>栏目 / 分类</th><th>发布日期</th><th>状态</th><th>知识库</th></tr></thead>
            <tbody>
              {docs && (docs.records || docs.items || []).map((d) => (
                <tr key={d.id}>
                  <td>
                    <div className="oa-doc-title" style={{ color: 'var(--aink)', fontWeight: 500 }} title={d.title}>{d.title || '(无标题)'}</div>
                    <div className="oa-doc-sub" style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 2 }}>源编号 {d.docId}{d.releaseTime ? ` · ${d.releaseTime}` : ''}</div>
                    {d.errorMsg && <div className="oa-doc-sub" style={{ fontSize: 11.5, color: 'var(--p-danger)', marginTop: 2 }}>{d.errorMsg}</div>}
                  </td>
                  <td>{jobTag(d.job)}</td>
                  <td>{d.category || '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{d.releaseTime || '—'}</td>
                  <td>{stTag(d.state)}</td>
                  <td>
                    {d.kbId ? <a className="v2-link oa-kb-name" href={'#/kb/' + d.kbId}>知识库 #{d.kbId}</a> : <span style={{ color: 'var(--p-t4)' }}>—</span>}
                    {d.kbFileId && <div style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 2 }}>file #{d.kbFileId}</div>}
                  </td>
                </tr>
              ))}
              {docs && !(docs.records || docs.items || []).length && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无记录（可先点右上角「预演」或「立即同步」）</td></tr>}
              {!docs && <tr><td colSpan={6} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>加载中…</td></tr>}
            </tbody>
          </table>
        </div>
        {docs && docs.total > 20 && <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}><Pager page={page} total={docs.total} size={20} onPage={(p) => setPage(p)} /></div>}
      </>
    )}

    {tab === 'runs' && (
      <>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
          <button className="v2-btn ghost" onClick={loadLogs}>刷新记录</button>
        </div>
        <div className="v2-tbl-wrap">
          <table className="v2-table">
            <thead><tr><th>开始时间</th><th>触发</th><th>来源</th><th>类型</th><th>状态</th><th style={{ textAlign: 'right' }}>扫描</th><th style={{ textAlign: 'right' }}>新增 / 更新</th><th style={{ textAlign: 'right' }}>无变化</th><th style={{ textAlign: 'right' }}>失败</th><th>摘要</th><th>操作</th></tr></thead>
            <tbody>
              {logs.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.startedAt || '—'}<div style={{ fontSize: 11.5, color: 'var(--p-t4)' }}>{r.finishedAt ? ('结束 ' + r.finishedAt) : (r.status === 'running' ? '进行中…' : '')}</div></td>
                  <td>{CS_TRIGGER[r.triggerType] || r.triggerType}</td>
                  <td>{CS_JOB[r.job] || r.job}</td>
                  <td>{r.mode === 'preview' ? '预演' : '同步'}</td>
                  <td>{runTag(r.status)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(r.totalCount)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(r.newCount)} / {fmt(r.updatedCount)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(r.unchangedCount)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{fmt(r.failedCount)}</td>
                  <td style={{ fontSize: 12 }}><div className="oa-summary-clamp" title={r.summary || ''}>{r.summary || '—'}</div></td>
                  <td><button className="v2-link" onClick={() => openRun(r)}>明细</button></td>
                </tr>
              ))}
              {!logs.length && <tr><td colSpan={11} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无运行记录</td></tr>}
            </tbody>
          </table>
        </div>
      </>
    )}

    {tab === 'settings' && (
      <div className="v2-card">
        <div className="ct">同步设置</div>
        <div className="cs">改动保存后立即生效；定时任务由后端进程内调度，无需服务器 crontab。</div>
        <div style={{ marginTop: 14, maxWidth: 720 }}>
          <div className="v2-fm-row"><label>启用定时同步</label><Switch on={form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} /><span style={{ fontSize: 11.5, color: 'var(--p-t4)', marginLeft: 10 }}>{st && st.enabled ? ('下次：' + (st.nextRunAt || '—')) : '当前未开启'}</span></div>
          <div className="v2-fm-row"><label>Cron 表达式</label><input className="v2-fm-i" value={form.cron} onChange={(e) => setForm({ ...form, cron: e.target.value })} placeholder="0 0 3 * * ?" style={{ maxWidth: 260 }} /><span style={{ fontSize: 11.5, color: 'var(--p-t4)', marginLeft: 10 }}>Spring 6 段 cron，默认每天 03:00（北京时间）</span></div>
          <div className="v2-fm-row"><label>同步年份</label><input className="v2-fm-i" value={form.year} maxLength={4} onChange={(e) => setForm({ ...form, year: e.target.value.replace(/[^\d]/g, '') })} placeholder="2026" style={{ maxWidth: 120 }} /><span style={{ fontSize: 11.5, color: 'var(--p-t4)', marginLeft: 10 }}>只同步该自然年的数据（当前口径 2026 年）</span></div>
          <div className="v2-fm-row"><label>同步来源</label>
            <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginTop: 4 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--p-t2)' }}><input type="checkbox" checked={(form.sources || []).includes('news')} onChange={() => toggleSource('news')} />门户新闻（抓取正文）</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--p-t2)' }}><input type="checkbox" checked={(form.sources || []).includes('notice')} onChange={() => toggleSource('notice')} />校内通知（标题索引）</label>
            </div>
          </div>
          <div className="v2-fm-row"><label>目标知识库</label>
            <div style={{ fontSize: 12.5, color: 'var(--p-t3)', lineHeight: 1.9 }}>
              <div>门户新闻 → {nk.name || '校园新闻库'}（#{nk.id || '—'}）{nk.exists ? ` · ${fmt(nk.fileCount)} 文件 / ${fmt(nk.chunkCount)} 知识块` : ' · 尚未创建'}</div>
              <div>校内通知 → {tk.name || '校内通知库'}（#{tk.id || '—'}）{tk.exists ? ` · ${fmt(tk.fileCount)} 文件 / ${fmt(tk.chunkCount)} 知识块` : ' · 首次同步自动创建'}</div>
            </div>
          </div>
          <div className="v2-fm-row"><label>挂载智能体</label>
            <div style={{ fontSize: 12.5, color: 'var(--p-t3)', lineHeight: 1.9 }}>
              <div>{ag.name || '知识助手'}（#{ag.id || '—'}）· 当前绑定知识库：{ag.kbIds || '—'}</div>
              <div>同步完成后自动确保新闻库与通知库已加入该智能体的知识库列表</div>
            </div>
          </div>
          <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
            <button className="v2-btn" disabled={!!busy} onClick={saveCfg}>{busy === 'save' ? '保存中…' : '保存设置'}</button>
            <button className="v2-btn ghost" disabled={!!busy} onClick={testConn}>{busy === 'test' ? '测试中…' : '测试数据源'}</button>
          </div>
        </div>
        <div className="v2-notice blue" style={{ marginTop: 18 }}>
          <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
          <span>
            数据来源：数据中台 81 PG <code>usr_data.t_wzqxt_xydtxw</code>（2026 门户新闻，按发布时间区间过滤，抓取原文正文）；<code>usr_data.t_xtbg_wdxxb</code>（校内通知，栏目 13/14/15、状态 1/2，按标题 + 发布部门 + 发布日期 + OA 原文链接建立标题索引，数据库视图无正文）。增量规则：按源文档 id 跟踪台账，内容指纹未变化则跳过；新增/变化时重写该篇 md 文件并重建 raw 向量知识块。既有的 1000 篇门户新闻文件会自动识别补登记，不重复向量化。每次同步完成后重算知识库统计、刷新检索缓存，并自动绑定到知识助手（agent 133）。
          </span>
        </div>
      </div>
    )}

    {detailRun && (
      <Modal title={`运行明细 #${detailRun.id || ''} · ${detailRun.mode === 'preview' ? '预演' : '同步'}`} width={980} onClose={() => setDetailRun(null)}
        footer={<button className="v2-btn ghost" onClick={() => setDetailRun(null)}>关闭</button>}>
        <div className="v2-notice blue" style={{ marginBottom: 12 }}><span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span><span>{detailRun.summary || '—'}</span></div>
        <div className="v2-tbl-wrap" style={{ maxHeight: 460, overflow: 'auto' }}>
          <table className="v2-table">
            <thead><tr><th>来源</th><th>标题</th><th>日期</th><th>动作</th><th>说明</th></tr></thead>
            <tbody>
              {(detailRun.details || []).map((x, i) => (
                <tr key={i}>
                  <td style={{ whiteSpace: 'nowrap' }}>{CS_JOB[x.job] || x.job || '—'}</td>
                  <td className="oa-run-doc"><div className="oa-run-doc-title">{x.title || '—'}{x.docId ? <span style={{ color: 'var(--p-t4)', fontSize: 11.5 }}> · {x.docId}</span> : null}</div></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{x.releaseTime || '—'}</td>
                  <td>{x.action === 'new' ? '新增' : (x.action === 'updated' ? '更新' : (x.action === 'failed' ? '失败' : (x.action || '—')))}</td>
                  <td style={{ fontSize: 12, color: x.action === 'failed' ? 'var(--p-danger)' : 'var(--p-t3)' }}>{x.message || '—'}</td>
                </tr>
              ))}
              {(!detailRun.details || !detailRun.details.length) && <tr><td colSpan={5} style={{ textAlign: 'center', padding: '28px', color: 'var(--p-t4)' }}>无明细（无变化项不逐条列出）</td></tr>}
            </tbody>
          </table>
        </div>
      </Modal>
    )}
  </>);
}

/* ================= 全局搜索（跨智能体/模型/用户/知识库/敏感词/能力） ================= */
const SEARCH_TYPE_META = {
  agent: { label: '智能体', page: 'agents', icon: 'spark' },
  model: { label: '模型', page: 'models', icon: 'chip' },
  user: { label: '用户', page: 'users', icon: 'users' },
  kb: { label: '知识库', page: 'kbadmin', icon: 'book' },
  sensitive: { label: '敏感词', page: 'sensitive', icon: 'warn' },
  cap: { label: '能力', page: null, icon: 'cap' },
};

export function GlobalSearchPage({ toast, go }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (kw) => {
    const word = (kw != null ? kw : q).trim();
    if (!word) return;
    setBusy(true);
    try { setRes(await aj('GET', '/admin/search?q=' + encodeURIComponent(word))); }
    catch (e) { toast('搜索失败：' + e.message); }
    finally { setBusy(false); }
  };
  const groups = {};
  (res || []).forEach((h) => { (groups[h.type] = groups[h.type] || []).push(h); });
  return (<>
    <Head title="全局搜索" sub="跨智能体、模型、用户、知识库、敏感词与能力条目（每类最多 5 条）" />
    <div className="v2-card" style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <input className="v2-search" style={{ flex: 1, minWidth: 260 }} value={q} autoFocus
          placeholder="输入关键词，如：机械 / deepseek / 张小艾 / 制度"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') run(); }} />
        <button className="v2-btn" onClick={() => run()} disabled={busy || !q.trim()}>{busy ? '搜索中…' : '搜索'}</button>
        {res != null && <button className="v2-btn ghost" onClick={() => { setRes(null); setQ(''); }}>清空</button>}
      </div>
    </div>
    {res != null && !res.length && <div className="v2-card" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--p-t4)' }}>没有匹配「{q}」的结果</div>}
    {Object.keys(groups).map((t) => {
      const meta = SEARCH_TYPE_META[t] || { label: t, page: null, icon: 'search' };
      return (
        <div className="v2-card" key={t} style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Icon name={meta.icon} size={15} />
            <span style={{ fontWeight: 600 }}>{meta.label}</span>
            <span className="v2-tag">{groups[t].length}</span>
            {meta.page && <button className="v2-link" style={{ marginLeft: 'auto' }} onClick={() => go && go(meta.page)}>去{meta.label}管理 →</button>}
          </div>
          <div className="v2-tbl-wrap">
            <table className="v2-table">
              <thead><tr><th>名称</th><th>说明</th><th style={{ width: 90 }}>ID</th></tr></thead>
              <tbody>
                {groups[t].map((h) => (
                  <tr key={t + '-' + h.id}>
                    <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{h.title}</td>
                    <td style={{ color: 'var(--p-t3)', maxWidth: 460, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.sub || '—'}</td>
                    <td style={{ color: 'var(--p-t4)' }}>{h.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    })}
  </>);
}

/* ================= 批量操作（智能体/模型/用户/敏感词） ================= */
const BATCH_SCOPES = [
  { key: 'agents', label: '智能体', icon: 'spark', permNote: 'admin.agent' },
  { key: 'models', label: '模型', icon: 'chip', permNote: 'admin.model' },
  { key: 'users', label: '用户', icon: 'users', permNote: 'admin.user' },
  { key: 'sensitive', label: '敏感词', icon: 'warn', permNote: 'admin.config' },
];

export function BatchOpsPage({ toast, go }) {
  const [scope, setScope] = useState('agents');
  const [list, setList] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const load = async (sc) => {
    setList(null); setSel(new Set());
    try {
      if (sc === 'agents') {
        const d = await aj('GET', '/agents?page=1&size=200&include_disabled=1&admin_view=1');
        setList((d && d.records) || []);
      } else if (sc === 'models') {
        const d = await aj('GET', '/models?page=1&size=200');
        setList((d && d.records) || []);
      } else if (sc === 'users') {
        const d = await aj('GET', '/users?page=1&size=200');
        setList((d && d.records) || []);
      } else {
        setList(await aj('GET', '/admin/sensitive-words'));
      }
    } catch (e) { setList([]); toast('加载失败：' + e.message); }
  };
  useEffect(() => { load(scope); }, [scope]);
  const toggle = (id) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setSel((p) => {
    if (p.size === (list || []).length) return new Set();
    return new Set((list || []).map((x) => x.id));
  });
  const act = async (action, danger) => {
    if (!sel.size) return toast('请先勾选要操作的行');
    const ids = [...sel];
    if (danger) {
      const ok = await confirmDialog({ title: '批量删除', text: `确认删除选中的 ${ids.length} 项？删除后不可恢复。`, okText: '删除', danger: true });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const path = scope === 'sensitive' ? '/admin/batch/sensitive-words' : '/admin/batch/' + scope;
      const r = await aj('POST', path, { ids, action });
      const skipped = (r && r.skipped && r.skipped.length) ? `，跳过当前管理员 ${r.skipped.length} 人` : '';
      toast(`已完成：成功 ${r.affected ?? 0} 项${skipped}`);
      load(scope);
    } catch (e) { toast('操作失败：' + e.message); }
    finally { setBusy(false); }
  };
  const statusCell = (x) => {
    if (scope === 'agents') return x.status === 1 ? <span className="v2-tag green">上架</span> : <span className="v2-tag red">下架</span>;
    if (scope === 'models') return x.status === 1 ? <span className="v2-tag green">启用</span> : <span className="v2-tag red">停用</span>;
    if (scope === 'users') return x.status === 1 ? <span className="v2-tag green">正常</span> : <span className="v2-tag red">停用</span>;
    return x.enabled === 1 ? <span className="v2-tag green">启用</span> : <span className="v2-tag gray">停用</span>;
  };
  const nameCell = (x) => scope === 'users'
    ? `${x.nickname || x.username}（${x.username}）`
    : (x.name || x.word || '');
  const subCell = (x) => {
    if (scope === 'agents') return x.description || '';
    if (scope === 'models') return x.provider || '';
    if (scope === 'users') return `角色 ${x.role || '—'} · ${x.email || ''}`;
    return x.category || '';
  };
  const actions = {
    agents: [['enable', '批量上架', false], ['disable', '批量下架', false], ['recommend', '批量推荐', false], ['unrecommend', '取消推荐', false], ['delete', '批量删除', true]],
    models: [['enable', '批量启用', false], ['disable', '批量停用', false]],
    users: [['enable', '批量启用', false], ['disable', '批量停用', false]],
    sensitive: [['enable', '批量启用', false], ['disable', '批量停用', false], ['delete', '批量删除', true]],
  }[scope] || [];
  const scopePage = { agents: 'agents', models: 'models', users: 'users', sensitive: 'sensitive' }[scope];
  return (<>
    <Head title="批量操作" sub="按域勾选后批量上架/下架、启停、推荐或删除；删除需二次确认，操作写入日志"
      right={<button className="v2-btn ghost" onClick={() => go && go(scopePage)}>前往{BATCH_SCOPES.find((s) => s.key === scope)?.label}管理 →</button>} />
    <div className="v2-card" style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {BATCH_SCOPES.map((s) => (
          <button key={s.key} className={`v2-btn${scope === s.key ? '' : ' ghost'}`} onClick={() => setScope(s.key)}>
            <Icon name={s.icon} size={14} style={{ marginRight: 6 }} />{s.label}
          </button>
        ))}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ color: 'var(--p-t3)', fontSize: 13 }}>已选 <b style={{ color: 'var(--aink)' }}>{sel.size}</b> / {list ? list.length : '—'}</span>
          {actions.map(([a, label, danger]) => (
            <button key={a} className={`v2-btn${danger ? ' danger' : ''}`} disabled={busy || !sel.size} onClick={() => act(a, danger)}>{label}</button>
          ))}
        </div>
      </div>
    </div>
    <div className="v2-tbl-wrap">
      <table className="v2-table">
        <thead><tr>
          <th style={{ width: 42 }}><input type="checkbox" checked={!!list && !!list.length && sel.size === list.length} onChange={toggleAll} /></th>
          <th>名称</th><th>说明</th><th style={{ width: 90 }}>状态</th><th style={{ width: 90 }}>ID</th>
        </tr></thead>
        <tbody>
          {(list || []).map((x) => (
            <tr key={x.id} onClick={() => toggle(x.id)} style={{ cursor: 'pointer' }}>
              <td><input type="checkbox" checked={sel.has(x.id)} onChange={() => toggle(x.id)} onClick={(e) => e.stopPropagation()} /></td>
              <td style={{ color: 'var(--aink)', fontWeight: 500 }}>{nameCell(x)}</td>
              <td style={{ color: 'var(--p-t3)', maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{subCell(x) || '—'}</td>
              <td>{statusCell(x)}</td>
              <td style={{ color: 'var(--p-t4)' }}>{x.id}</td>
            </tr>
          ))}
          {list && !list.length && <tr><td colSpan={5} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--p-t4)' }}>暂无数据</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="v2-notice blue" style={{ marginTop: 14 }}>
      <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="check" size={15} /></span>
      <span>说明：智能体「删除」会同时清理标签关联；用户批量停用会自动跳过当前登录管理员；所有批量操作都会记入操作日志（方法 ADMIN-BATCH）。</span>
    </div>
  </>);
}
