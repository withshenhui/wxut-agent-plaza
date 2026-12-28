import React, { useState, useEffect, useCallback } from 'react';
import { Modal, Pager, Select, useToast, Icon } from './ui.jsx';

const API_BASE = import.meta.env.PROD ? '/agent-plaza/api/v1' : '/api/v1';
const PAGE_SIZE = 20;

function authHeaders() {
  const tk = localStorage.getItem('admin_token') || localStorage.getItem('user_token') || '';
  return tk ? { Authorization: `Bearer ${tk}` } : {};
}

async function authedFetch(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...authHeaders(), ...(opts.headers || {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.code !== 200) {
    throw new Error((body && body.message) || `请求失败（${res.status}）`);
  }
  return body.data;
}

const fmtTime = (v) => (v ? String(v).replace('T', ' ').slice(0, 19) : '—');
const pct = (v) => (v == null ? '—' : (Number(v) * 100).toFixed(1) + '%');

const TABS = [
  { key: 'agents', label: '智能体表现' },
  { key: 'missed', label: '未命中问题' },
  { key: 'suggests', label: '知识补充任务' },
  { key: 'logs', label: '对话明细' },
  { key: 'office', label: 'AI 办事反馈' },
];

const SUG_STATUS = {
  pending: { label: '待处理', cls: 'mid' },
  adopted: { label: '已采纳', cls: 'ok' },
  ignored: { label: '已忽略', cls: 'off' },
};

export default function QualityAdmin({ toast: toastProp }) {
  const ctxToast = useToast();
  const toast = toastProp || ctxToast;
  const [days, setDays] = useState('30');
  const [tab, setTab] = useState('agents');

  const [overview, setOverview] = useState(null);
  const [agentQ, setAgentQ] = useState('');
  const [agentApplied, setAgentApplied] = useState('');
  const [agentPage, setAgentPage] = useState(1);

  const [missed, setMissed] = useState(null);
  const [missedAgent, setMissedAgent] = useState('');

  const [sugStatus, setSugStatus] = useState('pending');
  const [sugs, setSugs] = useState(null);
  const [sugPage, setSugPage] = useState(1);
  const [editing, setEditing] = useState(null); // { ...suggestion, draftAnswer, kbId }
  const [drafting, setDrafting] = useState(false);
  const [savingSug, setSavingSug] = useState(false);
  const [kbs, setKbs] = useState([]);

  const [logQ, setLogQ] = useState('');
  const [logAgent, setLogAgent] = useState('');
  const [logMissOnly, setLogMissOnly] = useState('');
  const [logApplied, setLogApplied] = useState({ q: '', agentId: '', missOnly: '' });
  const [logPage, setLogPage] = useState(1);
  const [logs, setLogs] = useState(null);

  const [officeStatus, setOfficeStatus] = useState('pending');
  const [officeQ, setOfficeQ] = useState('');
  const [officeApplied, setOfficeApplied] = useState('');
  const [officePage, setOfficePage] = useState(1);
  const [officeFb, setOfficeFb] = useState(null);
  const [handlingFb, setHandlingFb] = useState(null);
  const [savingFb, setSavingFb] = useState(false);

  const loadOverview = useCallback(() => {
    const sp = new URLSearchParams({ days, page: String(agentPage), size: '10' });
    if (agentApplied) sp.set('q', agentApplied);
    setOverview(null);
    authedFetch(`/admin/quality/overview?${sp.toString()}`)
      .then((d) => setOverview(d))
      .catch((e) => { setOverview({ summary: {}, agents: { records: [], total: 0 } }); toast('加载失败：' + e.message); });
  }, [days, agentPage, agentApplied, toast]);

  useEffect(() => { loadOverview(); }, [loadOverview]);

  const loadMissed = useCallback(() => {
    const sp = new URLSearchParams({ days, limit: '30' });
    if (missedAgent) sp.set('agentId', missedAgent);
    setMissed(null);
    authedFetch(`/admin/quality/top-missed?${sp.toString()}`)
      .then((d) => setMissed(d))
      .catch((e) => { setMissed([]); toast('加载失败：' + e.message); });
  }, [days, missedAgent, toast]);
  useEffect(() => { if (tab === 'missed') loadMissed(); }, [tab, loadMissed]);

  const loadSugs = useCallback(() => {
    const sp = new URLSearchParams({ page: String(sugPage), size: String(PAGE_SIZE) });
    if (sugStatus) sp.set('status', sugStatus);
    setSugs(null);
    authedFetch(`/admin/quality/suggestions?${sp.toString()}`)
      .then((d) => setSugs(d))
      .catch((e) => { setSugs({ records: [], total: 0 }); toast('加载失败：' + e.message); });
  }, [sugStatus, sugPage, toast]);
  useEffect(() => { if (tab === 'suggests') loadSugs(); }, [tab, loadSugs]);

  useEffect(() => {
    authedFetch('/kb/admin/list').then((d) => {
      setKbs(Array.isArray(d) ? d : []);
    }).catch(() => {});
  }, []);

  const loadLogs = useCallback(() => {
    const sp = new URLSearchParams({ days, page: String(logPage), size: String(PAGE_SIZE) });
    if (logApplied.q) sp.set('q', logApplied.q);
    if (logApplied.agentId) sp.set('agentId', logApplied.agentId);
    if (logApplied.missOnly) sp.set('missOnly', logApplied.missOnly);
    setLogs(null);
    authedFetch(`/admin/quality/logs?${sp.toString()}`)
      .then((d) => setLogs(d))
      .catch((e) => { setLogs({ records: [], total: 0 }); toast('加载失败：' + e.message); });
  }, [days, logPage, logApplied, toast]);
  useEffect(() => { if (tab === 'logs') loadLogs(); }, [tab, loadLogs]);

  const loadOfficeFb = useCallback(() => {
    const sp = new URLSearchParams({ days, page: String(officePage), size: String(PAGE_SIZE) });
    if (officeStatus) sp.set('status', officeStatus);
    if (officeApplied) sp.set('q', officeApplied);
    setOfficeFb(null);
    authedFetch(`/admin/quality/office-feedback?${sp.toString()}`)
      .then((d) => setOfficeFb(d))
      .catch((e) => { setOfficeFb({ summary: {}, records: { records: [], total: 0 } }); toast('加载失败：' + e.message); });
  }, [days, officeStatus, officePage, officeApplied, toast]);
  useEffect(() => { if (tab === 'office') loadOfficeFb(); }, [tab, loadOfficeFb]);

  const handleOfficeFb = async (handled) => {
    if (!handlingFb || savingFb) return;
    if (handled && !(handlingFb.note || '').trim()) {
      toast('请填写改进说明，保存后将自动用于优化后续同类问题的回答');
      return;
    }
    setSavingFb(true);
    try {
      await authedFetch(`/admin/quality/office-feedback/${handlingFb.id}/handle`, {
        method: 'PUT',
        body: JSON.stringify({ handled, note: handlingFb.note || '' }),
      });
      toast(handled ? '已标记处理，改进说明将用于优化后续同类回答' : '已重新打开该反馈');
      setHandlingFb(null);
      loadOfficeFb();
      loadOverview();
    } catch (e) { toast('操作失败：' + e.message); }
    setSavingFb(false);
  };

  const officeFbToSuggestion = async () => {
    if (!handlingFb || savingFb) return;
    setSavingFb(true);
    try {
      const r = await authedFetch(`/admin/quality/office-feedback/${handlingFb.id}/suggestion`, {
        method: 'POST',
        body: '{}',
      });
      toast(`已生成知识补充任务 #${r.suggestionId}`);
      setHandlingFb(null);
      loadOfficeFb();
      loadOverview();
    } catch (e) { toast('操作失败：' + e.message); }
    setSavingFb(false);
  };

  const summary = (overview && overview.summary) || {};
  const officeSummary = (officeFb && officeFb.summary) || {};
  const officeRows = (officeFb && officeFb.records && officeFb.records.records) || [];
  const officeTotal = (officeFb && officeFb.records && officeFb.records.total) || 0;
  const agentRows = (overview && overview.agents && overview.agents.records) || [];
  const agentTotal = (overview && overview.agents && overview.agents.total) || 0;
  const agentsForSelect = [{ value: '', label: '全部智能体' }, ...agentRows.map((a) => ({ value: a.id, label: a.name }))];

  const convertToSuggestion = async (item) => {
    try {
      const r = await authedFetch('/admin/quality/suggestions', {
        method: 'POST',
        body: JSON.stringify({ logId: item.latestLogId, agentId: item.latestAgentId, question: item.question }),
      });
      toast(`已生成知识补充任务 #${r.id}`);
      setMissedAgent('');
      setSugStatus('pending');
      setSugPage(1);
      setTab('suggests');
    } catch (e) { toast('操作失败：' + e.message); }
  };

  const runDraft = async () => {
    if (!editing) return;
    setDrafting(true);
    try {
      const r = await authedFetch(`/admin/quality/suggestions/${editing.id}/draft`, { method: 'POST', body: '{}' });
      setEditing((cur) => ({ ...cur, draftAnswer: r.draftAnswer || '' }));
      toast(r.sourceCount ? `已参考 ${r.sourceCount} 条知识原文起草` : 'AI 起草完成');
    } catch (e) { toast(e.message); }
    setDrafting(false);
  };

  const saveSuggestion = async (status) => {
    if (!editing) return;
    if (status === 'adopted' && !(editing.draftAnswer || '').trim()) {
      toast('请先填写或 AI 起草参考答案后再采纳');
      return;
    }
    setSavingSug(true);
    try {
      await authedFetch(`/admin/quality/suggestions/${editing.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status, draftAnswer: editing.draftAnswer || '', kbId: editing.kbId || null }),
      });
      toast(status === 'adopted' ? '已采纳' : status === 'ignored' ? '已忽略' : '已保存');
      setEditing(null);
      loadSugs();
      loadOverview();
    } catch (e) { toast('保存失败：' + e.message); }
    setSavingSug(false);
  };

  return (
    <>
      <div className="v2-page-head">
        <div>
          <div className="v2-ph-title">运营与质量</div>
          <div className="v2-ph-sub">智能体服务质量监测 · 未命中问题归集 · 知识库补充任务闭环</div>
        </div>
      </div>

      <div className="v2-filter-bar">
        <span style={{ fontSize: 12.5, color: 'var(--p-t3)' }}>统计周期</span>
        <Select value={days} onChange={(v) => { setDays(v); setAgentPage(1); setLogPage(1); setOfficePage(1); }}
          options={[{ value: '7', label: '近 7 天' }, { value: '30', label: '近 30 天' }, { value: '90', label: '近 90 天' }]} style={{ width: 130 }} />
        <button className="v2-btn ghost" onClick={() => { loadOverview(); if (tab === 'missed') loadMissed(); if (tab === 'suggests') loadSugs(); if (tab === 'logs') loadLogs(); if (tab === 'office') loadOfficeFb(); }}>刷新</button>
      </div>

      <div className="v2-q-stats">
        <div className="v2-q-stat"><div className="k">对话量</div><div className="v">{summary.chats ?? '—'}</div><div className="s">周期内 RAG 对话总数</div></div>
        <div className="v2-q-stat"><div className="k">未命中率</div><div className="v">{pct(summary.missRate)}</div><div className="s">{summary.misses ?? '—'} 次无检索结果或无引用</div></div>
        <div className="v2-q-stat"><div className="k">平均首字时延</div><div className="v">{summary.avgFirstToken != null ? `${Math.round(summary.avgFirstToken)} ms` : '—'}</div><div className="s">{summary.avgFirstToken != null ? '提问到首个正文可见字' : '新对话起采集'} · 总耗时 {summary.avgLatency != null ? `${Math.round(summary.avgLatency)} ms` : '—'}</div></div>
        <div className="v2-q-stat"><div className="k">满意度</div><div className="v">{pct(summary.satisfaction)}</div><div className="s">有帮助 {summary.upCount ?? 0} · 没帮助 {summary.downCount ?? 0}</div></div>
        <div className="v2-q-stat"><div className="k">待处理补充</div><div className="v">{summary.pendingSuggestions ?? 0}</div><div className="s">待采纳/忽略的知识补充任务</div></div>
        <div className="v2-q-stat"><div className="k">AI 办事满意度</div><div className="v">{pct(summary.officeSatisfaction)}</div><div className="s">有帮助 {summary.officeUpCount ?? 0} · 没帮助 {summary.officeDownCount ?? 0} · 待改进 {summary.officePendingFeedback ?? 0}</div></div>
      </div>

      <div className="v2-filter-bar" style={{ marginTop: 4 }}>
        {TABS.map((t) => (
          <button key={t.key} className={'v2-btn' + (tab === t.key ? '' : ' ghost')} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>

      {tab === 'agents' && (
        <div className="v2-tbl-wrap">
          <div className="v2-filter-bar" style={{ margin: 0, borderBottom: '1px solid var(--p-line)', borderRadius: 0 }}>
            <input className="v2-search" value={agentQ} onChange={(e) => setAgentQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { setAgentPage(1); setAgentApplied(agentQ.trim()); } }}
              placeholder="搜索智能体名称" style={{ width: 200 }} />
            <button className="v2-btn" onClick={() => { setAgentPage(1); setAgentApplied(agentQ.trim()); }}>查询</button>
            <button className="v2-btn ghost" onClick={() => { setAgentQ(''); setAgentApplied(''); setAgentPage(1); }}>重置</button>
          </div>
          <table className="v2-table">
            <thead>
              <tr><th>智能体</th><th>对话量</th><th>未命中率</th><th>引用率</th><th>首字时延</th><th>总耗时</th><th>平均字数</th><th>满意度</th><th>累计访问</th><th>最近对话</th></tr>
            </thead>
            <tbody>
              {agentRows.map((a) => (
                <tr key={a.id}>
                  <td>
                    <span style={{ fontWeight: 500, color: 'var(--aink)' }}>{a.name}</span>
                    {a.publishStatus && a.publishStatus !== 'published' && <span className="v2-tag mid" style={{ marginLeft: 6 }}>{a.publishStatus === 'private' ? '未公开' : a.publishStatus === 'pending' ? '待审核' : a.publishStatus}</span>}
                  </td>
                  <td className="num">{a.chats ?? 0}</td>
                  <td className="num" style={{ color: (a.missRate || 0) > 0.2 ? '#C66A1A' : undefined }}>{pct(a.missRate)}</td>
                  <td className="num">{pct(a.citeRate)}</td>
                  <td className="num">{a.avgFirstToken != null ? `${Math.round(a.avgFirstToken)} ms` : '—'}</td>
                  <td className="num">{a.avgLatency != null ? `${Math.round(a.avgLatency)} ms` : '—'}</td>
                  <td className="num">{a.avgChars != null ? Math.round(a.avgChars) : '—'}</td>
                  <td className="num">{a.upCount || a.downCount ? `${a.upCount} / ${a.downCount}` : '—'}</td>
                  <td className="num">{a.visitCount ?? 0}</td>
                  <td className="num" style={{ color: 'var(--p-t4)', whiteSpace: 'nowrap' }}>{fmtTime(a.lastChatAt)}</td>
                </tr>
              ))}
              {!agentRows.length && (
                <tr><td colSpan={10} style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--p-t4)' }}>{overview === null ? '加载中…' : '该周期内暂无对话记录'}</td></tr>
              )}
            </tbody>
          </table>
          <div className="v2-tbl-foot">
            <span>按对话量倒序 · 首字时延=提问到首个正文可见字（新对话起采集） · 满意度列展示 有帮助 / 没帮助 次数</span>
            <Pager page={agentPage} total={agentTotal} size={10} onPage={setAgentPage} />
          </div>
        </div>
      )}

      {tab === 'missed' && (
        <div className="v2-tbl-wrap">
          <div className="v2-filter-bar" style={{ margin: 0, borderBottom: '1px solid var(--p-line)', borderRadius: 0 }}>
            <Select value={missedAgent} onChange={(v) => setMissedAgent(v)} options={agentsForSelect} style={{ width: 200 }} />
            <span style={{ fontSize: 12, color: 'var(--p-t4)' }}>展示周期内未命中（无检索结果或回答无引用）且尚未处理的提问</span>
          </div>
          <table className="v2-table">
            <thead><tr><th>问题</th><th>次数</th><th>涉及智能体</th><th>最近出现</th><th>操作</th></tr></thead>
            <tbody>
              {(missed || []).map((m, i) => (
                <tr key={m.question + i}>
                  <td style={{ whiteSpace: 'normal', maxWidth: 460, color: 'var(--aink)' }}>{m.question}</td>
                  <td className="num">{m.count}</td>
                  <td style={{ color: 'var(--p-t2)', whiteSpace: 'normal', maxWidth: 220 }}>{m.agentNames || '—'}</td>
                  <td className="num" style={{ color: 'var(--p-t4)', whiteSpace: 'nowrap' }}>{fmtTime(m.lastAt)}</td>
                  <td><button className="v2-link" onClick={() => convertToSuggestion(m)}>转补充任务</button></td>
                </tr>
              ))}
              {(!missed || !missed.length) && (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--p-t4)' }}>{missed === null ? '加载中…' : '没有待处理的未命中问题，运营状态良好'}</td></tr>
              )}
            </tbody>
          </table>
          <div className="v2-tbl-foot"><span>按出现次数倒序 · 转补充任务后该问题所有未命中记录自动标记为已处理</span></div>
        </div>
      )}

      {tab === 'suggests' && (
        <div className="v2-tbl-wrap">
          <div className="v2-filter-bar" style={{ margin: 0, borderBottom: '1px solid var(--p-line)', borderRadius: 0 }}>
            <Select value={sugStatus} onChange={(v) => { setSugStatus(v); setSugPage(1); }}
              options={[{ value: '', label: '全部状态' }, { value: 'pending', label: '待处理' }, { value: 'adopted', label: '已采纳' }, { value: 'ignored', label: '已忽略' }]} style={{ width: 150 }} />
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--p-t4)' }}>共 {sugs ? (sugs.total ?? 0) : '…'} 条</span>
          </div>
          <table className="v2-table">
            <thead><tr><th>问题</th><th>来源智能体</th><th>状态</th><th>参考答案</th><th>创建时间</th><th>操作</th></tr></thead>
            <tbody>
              {((sugs && sugs.records) || []).map((s) => {
                const st = SUG_STATUS[s.status] || { label: s.status, cls: 'off' };
                return (
                  <tr key={s.id}>
                    <td style={{ whiteSpace: 'normal', maxWidth: 320, color: 'var(--aink)' }}>{s.question}</td>
                    <td style={{ color: 'var(--p-t2)', whiteSpace: 'nowrap' }}>{s.agentName || '—'}</td>
                    <td><span className={`v2-tag ${st.cls}`}>{st.label}</span></td>
                    <td style={{ whiteSpace: 'normal', maxWidth: 320, color: 'var(--p-t2)' }}>{s.draftAnswer ? s.draftAnswer.slice(0, 80) + (s.draftAnswer.length > 80 ? '…' : '') : <span style={{ color: 'var(--p-t4)' }}>未起草</span>}</td>
                    <td className="num" style={{ color: 'var(--p-t4)', whiteSpace: 'nowrap' }}>{fmtTime(s.createdAt)}</td>
                    <td>
                      <button className="v2-link" onClick={() => setEditing({ ...s, draftAnswer: s.draftAnswer || '', kbId: s.kbId || '' })}>
                        {s.status === 'pending' ? '处理' : '查看'}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!((sugs && sugs.records) || []).length && (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--p-t4)' }}>{sugs === null ? '加载中…' : '暂无知识补充任务'}</td></tr>
              )}
            </tbody>
          </table>
          <div className="v2-tbl-foot">
            <span>AI 起草仅基于绑定知识库原文，不做编造</span>
            <Pager page={sugPage} total={(sugs && sugs.total) || 0} size={PAGE_SIZE} onPage={setSugPage} />
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="v2-tbl-wrap">
          <div className="v2-filter-bar" style={{ margin: 0, borderBottom: '1px solid var(--p-line)', borderRadius: 0 }}>
            <input className="v2-search" value={logQ} onChange={(e) => setLogQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { setLogPage(1); setLogApplied({ q: logQ.trim(), agentId: logAgent, missOnly: logMissOnly }); } }}
              placeholder="搜索问题内容" style={{ width: 200 }} />
            <Select value={logAgent} onChange={(v) => setLogAgent(v)} options={agentsForSelect} style={{ width: 180 }} />
            <Select value={logMissOnly} onChange={(v) => setLogMissOnly(v)}
              options={[{ value: '', label: '全部状态' }, { value: '1', label: '仅未命中' }]} style={{ width: 130 }} />
            <button className="v2-btn" onClick={() => { setLogPage(1); setLogApplied({ q: logQ.trim(), agentId: logAgent, missOnly: logMissOnly }); }}>查询</button>
            <button className="v2-btn ghost" onClick={() => { setLogQ(''); setLogAgent(''); setLogMissOnly(''); setLogPage(1); setLogApplied({ q: '', agentId: '', missOnly: '' }); }}>重置</button>
          </div>
          <table className="v2-table">
            <thead><tr><th>时间</th><th>用户</th><th>智能体</th><th>问题</th><th>命中/引用</th><th>时延（首字 / 总）</th><th>状态</th><th>反馈</th></tr></thead>
            <tbody>
              {((logs && logs.records) || []).map((l) => (
                <tr key={l.id}>
                  <td className="num" style={{ color: 'var(--p-t4)', whiteSpace: 'nowrap' }}>{fmtTime(l.createdAt)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{l.nickname || l.username || <span style={{ color: 'var(--p-t4)' }}>游客</span>}</td>
                  <td style={{ whiteSpace: 'nowrap', color: 'var(--p-t2)' }}>{l.agentName || '—'}</td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 300, color: 'var(--aink)' }}>{l.question}</td>
                  <td className="num">{l.hitCount ?? 0} / {l.citationCount ?? 0}</td>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>{l.firstTokenMs != null ? `${l.firstTokenMs}` : '—'} / {l.latencyMs != null ? `${l.latencyMs}` : '—'} ms</td>
                  <td>
                    {l.status === 'ok' && <span className="v2-tag ok">正常</span>}
                    {l.status === 'no_hit' && <span className="v2-tag mid">未命中</span>}
                    {l.status === 'error' && <span className="v2-tag red">异常</span>}
                    {l.status === 'chitchat' && <span className="v2-tag off">闲聊</span>}
                  </td>
                  <td>{l.feedback === 1 ? <span className="v2-tag ok">有帮助</span> : l.feedback === -1 ? <span className="v2-tag red">没帮助</span> : '—'}</td>
                </tr>
              ))}
              {!((logs && logs.records) || []).length && (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--p-t4)' }}>{logs === null ? '加载中…' : '暂无对话日志'}</td></tr>
              )}
            </tbody>
          </table>
          <div className="v2-tbl-foot">
            <span>按时间倒序 · 仅记录知识库 RAG 智能体对话 · 时延列为 首字时延 / 总耗时，首字时延仅新对话起有值</span>
            <Pager page={logPage} total={(logs && logs.total) || 0} size={PAGE_SIZE} onPage={setLogPage} />
          </div>
        </div>
      )}

      {tab === 'office' && (
        <div className="v2-tbl-wrap">
          <div className="v2-filter-bar" style={{ margin: 0, borderBottom: '1px solid var(--p-line)', borderRadius: 0 }}>
            <Select value={officeStatus} onChange={(v) => { setOfficeStatus(v); setOfficePage(1); }}
              options={[
                { value: 'pending', label: '待处理差评' },
                { value: 'down', label: '全部差评' },
                { value: 'handled', label: '已处理差评' },
                { value: 'all', label: '全部反馈' },
              ]} style={{ width: 150 }} />
            <input className="v2-search" value={officeQ} onChange={(e) => setOfficeQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { setOfficePage(1); setOfficeApplied(officeQ.trim()); } }}
              placeholder="搜索咨询问题 / 用户" style={{ width: 200 }} />
            <button className="v2-btn" onClick={() => { setOfficePage(1); setOfficeApplied(officeQ.trim()); }}>查询</button>
            <button className="v2-btn ghost" onClick={() => { setOfficeQ(''); setOfficeApplied(''); setOfficePage(1); }}>重置</button>
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--p-t4)' }}>
              有帮助 {officeSummary.upCount ?? 0} · 没帮助 {officeSummary.downCount ?? 0} · 待改进 {officeSummary.pendingCount ?? 0}
            </span>
          </div>
          <table className="v2-table">
            <thead><tr><th>时间</th><th>用户</th><th>咨询问题</th><th>回答摘要</th><th>反馈</th><th>原因 / 补充说明</th><th>处理状态</th><th>操作</th></tr></thead>
            <tbody>
              {officeRows.map((r) => (
                <tr key={r.id}>
                  <td className="num" style={{ color: 'var(--p-t4)', whiteSpace: 'nowrap' }}>{fmtTime(r.feedbackAt || r.createdAt)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.nickname || r.username || r.userName || '—'}</td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 260, color: 'var(--aink)' }}>{r.question}</td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 260, color: 'var(--p-t2)' }}>{r.answerSummary || '—'}</td>
                  <td>{r.feedback === 1 ? <span className="v2-tag ok">有帮助</span> : <span className="v2-tag red">没帮助</span>}</td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 240, color: 'var(--p-t2)' }}>
                    {r.feedbackReason ? <span className="v2-tag mid" style={{ marginRight: 4 }}>{r.feedbackReason}</span> : null}
                    {r.feedbackNote || (r.feedbackReason ? '' : '—')}
                  </td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 220 }}>
                    {r.feedback === 1 ? '—' : r.feedbackHandled === 1 ? (
                      <>
                        <span className="v2-tag ok">已处理</span>
                        {r.feedbackHandleNote ? <div style={{ fontSize: 12, color: 'var(--p-t3)', marginTop: 4 }}>{r.feedbackHandleNote}</div> : null}
                      </>
                    ) : <span className="v2-tag mid">待处理</span>}
                  </td>
                  <td>
                    {r.feedback === -1 ? (
                      <button className="v2-link" onClick={() => setHandlingFb({ ...r, note: r.feedbackHandleNote || '' })}>
                        {r.feedbackHandled === 1 ? '查看/修改' : '处理'}
                      </button>
                    ) : '—'}
                  </td>
                </tr>
              ))}
              {!officeRows.length && (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--p-t4)' }}>{officeFb === null ? '加载中…' : '暂无符合条件的 AI 办事反馈'}</td></tr>
              )}
            </tbody>
          </table>
          <div className="v2-tbl-foot">
            <span>差评可填写改进说明（自动用于优化后续同类回答），或转「知识补充任务」补充制度知识</span>
            <Pager page={officePage} total={officeTotal} size={PAGE_SIZE} onPage={setOfficePage} />
          </div>
        </div>
      )}

      {handlingFb && (
        <Modal
          title={`AI 办事反馈 #${handlingFb.id}`}
          width={680}
          onClose={() => setHandlingFb(null)}
          footer={<>
            {handlingFb.feedbackHandled === 1 && (
              <button className="v2-btn ghost" disabled={savingFb} onClick={() => handleOfficeFb(false)}>重新打开</button>
            )}
            <button className="v2-btn ghost" disabled={savingFb} onClick={officeFbToSuggestion}>转知识补充任务</button>
            <button className="v2-btn" disabled={savingFb} onClick={() => handleOfficeFb(true)}>保存处理</button>
            <button className="v2-btn ghost" onClick={() => setHandlingFb(null)}>关闭</button>
          </>}
        >
          <div className="v2-fm-row">
            <span className="v2-fm-label">咨询问题</span>
            <div className="v2-fm-body" style={{ color: 'var(--aink)', fontWeight: 500, whiteSpace: 'normal' }}>{handlingFb.question}</div>
          </div>
          <div className="v2-fm-row">
            <span className="v2-fm-label">用户反馈</span>
            <div className="v2-fm-body">
              <span className="v2-tag red" style={{ marginRight: 6 }}>没帮助</span>
              {handlingFb.feedbackReason ? <span className="v2-tag mid" style={{ marginRight: 6 }}>{handlingFb.feedbackReason}</span> : null}
              <span style={{ color: 'var(--p-t2)', whiteSpace: 'normal' }}>{handlingFb.feedbackNote || '未填写补充说明'}</span>
            </div>
          </div>
          <div className="v2-fm-row">
            <span className="v2-fm-label">回答摘要</span>
            <div className="v2-fm-body" style={{ color: 'var(--p-t2)', whiteSpace: 'normal' }}>{handlingFb.answerSummary || '—'}</div>
          </div>
          <div className="v2-fm-row">
            <span className="v2-fm-label">改进说明</span>
            <div className="v2-fm-body">
              <textarea className="v2-textarea" rows={5} value={handlingFb.note} disabled={savingFb}
                onChange={(e) => setHandlingFb((cur) => ({ ...cur, note: e.target.value }))}
                placeholder="例如：请假流程需提醒先与学院人事秘书确认假种；补充人事系统入口说明。保存后会自动参考该说明优化后续同类问题的回答。" style={{ width: '100%' }} />
              <div style={{ fontSize: 11.5, color: 'var(--p-t4)', marginTop: 6, lineHeight: 1.6 }}>
                保存处理后，后续相似问题生成回答时会自动参考该改进说明；如需补充制度原文，请点「转知识补充任务」。
              </div>
            </div>
          </div>
        </Modal>
      )}

      {editing && (
        <Modal
          title={`知识补充任务 #${editing.id}`}
          width={720}
          onClose={() => setEditing(null)}
          footer={<>
            {editing.status === 'pending' && <button className="v2-btn ghost" disabled={savingSug} onClick={() => saveSuggestion('ignored')}>忽略</button>}
            {editing.status === 'pending' && <button className="v2-btn" disabled={savingSug} onClick={() => saveSuggestion('adopted')}>采纳并标记完成</button>}
            <button className="v2-btn ghost" onClick={() => setEditing(null)}>关闭</button>
          </>}
        >
          <div className="v2-fm-row">
            <span className="v2-fm-label">用户问题</span>
            <div className="v2-fm-body" style={{ color: 'var(--aink)', fontWeight: 500, whiteSpace: 'normal' }}>{editing.question}</div>
          </div>
          <div className="v2-fm-row">
            <span className="v2-fm-label">来源智能体</span>
            <div className="v2-fm-body" style={{ color: 'var(--p-t2)' }}>{editing.agentName || '—'}</div>
          </div>
          <div className="v2-fm-row">
            <span className="v2-fm-label">关联知识库</span>
            <div className="v2-fm-body">
              <Select value={editing.kbId || ''} onChange={(v) => setEditing((cur) => ({ ...cur, kbId: v }))}
                placeholder="默认使用智能体绑定知识库"
                options={[{ value: '', label: '默认（智能体绑定知识库）' }, ...kbs.map((k) => ({ value: k.id, label: k.name }))]} />
            </div>
          </div>
          <div className="v2-fm-row">
            <span className="v2-fm-label">参考答案</span>
            <div className="v2-fm-body">
              <textarea className="v2-textarea" rows={9} value={editing.draftAnswer} disabled={editing.status !== 'pending'}
                onChange={(e) => setEditing((cur) => ({ ...cur, draftAnswer: e.target.value }))}
                placeholder="可点击下方「AI 起草」基于知识原文生成初稿，再人工校对后采纳" style={{ width: '100%' }} />
              {editing.status === 'pending' && (
                <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button className="v2-btn ghost" disabled={drafting} onClick={runDraft}>{drafting ? '正在检索原文并起草…' : 'AI 起草'}</button>
                  <span style={{ fontSize: 12, color: 'var(--p-t4)' }}>AI 仅依据检索到的制度原文生成，未检索到原文时会提示人工填写</span>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
