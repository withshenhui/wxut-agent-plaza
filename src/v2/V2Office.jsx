import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getOfficeHistory, createOfficeGuide, getOfficeGuide,
  startOfficeGuide, doneOfficeGuide, feedbackOfficeGuide,
} from '../api/office';
import { pageRecords } from '../api/form';
import { Icon } from './ui.jsx';

const STATUS_TEXT = { generated: '已生成', started: '办理中', done: '已完成' };
const STATUS_CLS = { generated: 'blue', started: 'amber', done: 'green' };

const QUICK_ASKS = [
  '我想处理一下我的请假信息',
  '职称评审需要哪些条件和材料？',
  '年度考核登记表怎么填？',
  '科研业绩统计包含哪些内容？',
  '教师基本信息采集需要核对什么？',
];

const stripNum = (x) => String(x == null ? '' : x).replace(/^\s*\d+\s*[.、)）]\s*/, '');

const FB_REASONS = ['信息不准确', '内容不完整', '缺少办理入口', '没解决我的问题', '其他'];

function statusTag(s) {
  return <span className={`v2t-tag ${STATUS_CLS[s] || 'grey'}`}>{STATUS_TEXT[s] || s}</span>;
}

/** 制度原文引用卡片 */
function CitationList({ citations }) {
  if (!citations || !citations.length) return null;
  return (
    <div className="v2off-cites">
      {citations.map((c) => (
        <div className="v2off-cite" key={c.no}>
          <div className="v2off-cite-head">
            <span className="v2off-cite-no">[{c.no}]</span>
            <span className="v2off-cite-doc">{c.doc || '学校制度'}</span>
            {c.loc ? <span className="v2off-cite-loc">{c.loc}</span> : null}
          </div>
          {c.type === 'qa' ? (
            <div className="v2off-cite-body">
              <div className="q">问：{c.q}</div>
              <div className="a">答：{c.a}</div>
            </div>
          ) : (
            <div className="v2off-cite-body raw">{c.txt}</div>
          )}
        </div>
      ))}
    </div>
  );
}

const RULE_SECTIONS = [
  { key: 'eligibility', label: '政策规定与办理条件', color: '#2563EB' },
  { key: 'materials', label: '所需材料', color: '#0E7490' },
  { key: 'steps', label: '办理步骤', color: '#7C3AED' },
  { key: 'cautions', label: '注意事项', color: '#B45309' },
];

/** 对话中的 AI 回复：规则要点 + 制度依据 + 业务系统入口 + 智能填报联动 */
function Reply({ data, templates, toast, onStartFill, onChanged }) {
  const g = data.guide || {};
  const citations = data.citations || [];
  const systems = data.systems || [];
  const [citesOpen, setCitesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(data.status);
  const [fb, setFb] = useState(data.feedback === 1 || data.feedback === -1 ? data.feedback : 0);
  const [fbReason, setFbReason] = useState(data.feedbackReason || '');
  const [fbNote, setFbNote] = useState(data.feedbackNote || '');
  const [fbPanel, setFbPanel] = useState(false);
  const [fbBusy, setFbBusy] = useState(false);

  const lists = {};
  RULE_SECTIONS.forEach((s) => { lists[s.key] = g[s.key] || []; });
  const bothEM = lists.eligibility.length > 0 && lists.materials.length > 0;

  const copyReply = () => {
    const lines = ['【AI 办事咨询】', '咨询问题：' + (data.question || '')];
    if (g.summary) lines.push('', '回复：' + g.summary);
    RULE_SECTIONS.forEach((s) => {
      const list = lists[s.key];
      if (!list.length) return;
      lines.push('', '【' + s.label + '】');
      list.forEach((x, i) => lines.push((s.key === 'steps' ? (i + 1) + '. ' : '- ') + (s.key === 'steps' ? stripNum(x) : x)));
    });
    if (citations.length) {
      lines.push('', '【制度依据】');
      citations.forEach((c) => lines.push(`[${c.no}] ${c.doc || ''} ${c.loc || ''}`));
    }
    if (systems.length) {
      lines.push('', '【办理入口】');
      systems.forEach((s) => lines.push(`- ${s.name}：${s.url}`));
    }
    try {
      navigator.clipboard.writeText(lines.join('\n'));
      toast('已复制本次回复全文');
    } catch (e) { toast('复制失败，请手动选择文本复制'); }
  };

  const doStart = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await startOfficeGuide(data.id);
      if (!r || !r.templateId) { toast('该事项暂未关联可填报模板'); return; }
      toast(`已进入「${r.templateName || '智能填报'}」，历史填写内容会自动预填`);
      onStartFill(r.templateId);
    } catch (e) {
      toast(e.message || '进入智能填报失败');
    } finally { setBusy(false); }
  };

  const doDone = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await doneOfficeGuide(data.id);
      setStatus('done');
      toast('已标记办理完成');
      if (onChanged) onChanged();
    } catch (e) { toast(e.message || '操作失败'); } finally { setBusy(false); }
  };

  const submitFb = async (value, reason, note) => {
    if (fbBusy || !data.id) return;
    if (value === fb && value === 1) { setFbPanel(false); return; }
    setFbBusy(true);
    try {
      const r = await feedbackOfficeGuide(data.id, {
        feedback: value,
        reason: value === -1 ? (reason || '') : '',
        note: value === -1 ? (note || '') : '',
      });
      setFb(value);
      setFbReason(value === -1 ? String((r && r.feedbackReason) || reason || '') : '');
      setFbNote(value === -1 ? String((r && r.feedbackNote) || note || '') : '');
      setFbPanel(false);
      toast(value === 1 ? '感谢反馈：已记录这个回答有帮助' : '已记录反馈，我们会结合说明持续优化');
      if (onChanged) onChanged();
    } catch (e) {
      toast((e && e.message) || '反馈提交失败，请稍后重试');
    } finally { setFbBusy(false); }
  };

  return (
    <div className="v2off-reply">
      {g.summary ? (
        <div className="v2off-reply-sum">
          <div className="sum-t"><Icon name="spark" size={14} /><span>结论摘要</span></div>
          <div className="sum-b">{g.summary}</div>
        </div>
      ) : null}

      {data.notice ? (
        <div className="v2off-notice"><Icon name="info" size={14} /><span>{data.notice}</span></div>
      ) : null}

      {(lists.eligibility.length + lists.materials.length + lists.steps.length + lists.cautions.length) > 0 && (
        <div className="v2off-rules">
          {RULE_SECTIONS.map((s) => {
            const list = lists[s.key];
            if (!list.length) return null;
            const wide = s.key === 'steps' || s.key === 'cautions' || !bothEM;
            return (
              <div className={`v2off-rule${wide ? ' wide' : ''}`} key={s.key}>
                <div className="v2off-rule-h">
                  <span className="bar" style={{ background: s.color }} />
                  <span className="t">{s.label}</span>
                  <span className="c">{list.length} 条</span>
                </div>
                {s.key === 'steps' ? (
                  <ol className="v2off-steps">
                    {list.map((x, i) => (
                      <li key={i}><span className="n">{i + 1}</span><span className="tx">{stripNum(x)}</span></li>
                    ))}
                  </ol>
                ) : (
                  <ul className="v2off-list">
                    {list.map((x, i) => (
                      <li key={i}><span className="dot" /><span>{x}</span></li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {citations.length > 0 && (
        <>
          <button type="button" className={`v2off-cite-toggle${citesOpen ? ' open' : ''}`}
            onClick={() => setCitesOpen((v) => !v)} aria-expanded={citesOpen}>
            <Icon name="books" size={14} />
            <b>制度依据 {citations.length} 条</b>
            <span className="tags">{Array.from(new Set(citations.map((c) => c.doc).filter(Boolean))).slice(0, 3).join(' · ')}</span>
            <Icon name="chevR" size={13} />
          </button>
          {citesOpen ? <CitationList citations={citations} /> : null}
        </>
      )}

      {systems.length > 0 && (
        <div className="v2off-entries">
          <div className="v2off-entries-head">
            <span className="bar" />
            <b>办理入口</b>
            <span className="line" />
            <span className="hint">无法在本页直接提交，请点击「前往办理」跳转至对应业务系统</span>
          </div>
          <div className="v2off-entry-list">
            {systems.map((s) => (
              <a className="v2off-entry" key={s.key} href={s.url} target="_blank" rel="noopener noreferrer"
                title={`打开${s.name}`}>
                <span className="ic"><Icon name="building" size={16} /></span>
                <span className="tx"><b>{s.name}</b><em>{s.note}</em></span>
                <span className="go">前往办理<Icon name="ext" size={12} /></span>
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="v2off-reply-actions">
        <span className="meta">{data.createdAt ? `咨询时间：${data.createdAt}` : ''}{statusTag(status)}</span>
        <button className="v2-btn ghost" onClick={copyReply}><Icon name="doclog" size={13} />复制回复</button>
        {data.templateId && status !== 'done' ? (
          <button className="v2-btn ghost" onClick={doDone} disabled={busy}>
            <Icon name="check" size={13} />标记已办完
          </button>
        ) : null}
        {data.templateId ? (
          <button className="v2-btn primary" onClick={doStart} disabled={busy}>
            {busy ? '处理中…' : '进入智能填报'}<Icon name="chevR" size={13} />
          </button>
        ) : null}
      </div>

      <div className="v2off-fb">
        {fbPanel ? (
          <div className="v2off-fb-panel">
            <div className="v2off-fb-panel-h">
              <span>哪些地方没帮到你？<em>（选填，用于持续优化办事指引）</em></span>
            </div>
            <div className="v2off-fb-chips">
              {FB_REASONS.map((r) => (
                <button type="button" key={r} className={`v2off-fb-chip${fbReason === r ? ' on' : ''}`}
                  onClick={() => setFbReason(fbReason === r ? '' : r)}>{r}</button>
              ))}
            </div>
            <textarea className="v2t-inp-ta v2off-fb-note" rows={2} maxLength={500}
              placeholder="还可以补充具体说明，例如缺少哪份材料、哪个办理入口有问题…"
              value={fbNote} onChange={(e) => setFbNote(e.target.value)} />
            <div className="v2off-fb-acts">
              {fb === -1 ? (
                <button type="button" className="v2-btn ghost" disabled={fbBusy} onClick={() => submitFb(1, '', '')}>
                  <Icon name="thumbUp" size={13} />改为有帮助
                </button>
              ) : null}
              <span style={{ flex: 1 }} />
              <button type="button" className="v2-btn ghost" disabled={fbBusy} onClick={() => setFbPanel(false)}>取消</button>
              <button type="button" className="v2-btn primary" disabled={fbBusy} onClick={() => submitFb(-1, fbReason, fbNote)}>
                {fbBusy ? '提交中…' : '提交反馈'}<Icon name="send" size={12} />
              </button>
            </div>
          </div>
        ) : fb === 1 ? (
          <div className="v2-fb">
            <div className="v2-fb-done">
              <span className="v2-fb-done-txt"><Icon name="thumbUp" size={14} />感谢反馈：这个回答有帮助</span>
              <button type="button" className="v2-fb-link" onClick={() => setFbPanel(true)}>修改反馈</button>
            </div>
          </div>
        ) : fb === -1 ? (
          <div className="v2-fb">
            <div className="v2-fb-done">
              <span className="v2-fb-done-txt"><Icon name="thumbDown" size={14} />已记录：这个回答没帮助，我们会结合反馈持续优化</span>
              {fbReason ? <span className="v2-fb-why">原因：{fbReason}</span> : null}
              <button type="button" className="v2-fb-link" onClick={() => setFbPanel(true)}>修改反馈</button>
            </div>
          </div>
        ) : (
          <div className="v2-fb">
            <span className="v2-fb-q">这个回答有帮助吗？</span>
            <button type="button" className="v2-fb-btn up" disabled={fbBusy} onClick={() => submitFb(1, '', '')}>
              <Icon name="thumbUp" size={14} />有帮助
            </button>
            <button type="button" className="v2-fb-btn down" disabled={fbBusy} onClick={() => setFbPanel(true)}>
              <Icon name="thumbDown" size={14} />没帮助
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- 办事与填报：大厅入口（搜索式对话框）
   点击发送后跳转到独立结果页（#/teacher/office?q=...），结果页展示制度规则 + 制度依据 + 业务系统入口。 ---------- */
export function OfficeSection({ user, requireLogin, toast }) {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [history, setHistory] = useState(null);
  const [fillTotal, setFillTotal] = useState(0);

  const loadHistory = useCallback(() => {
    if (!user) { setHistory({ records: [], stats: { total: 0, started: 0, done: 0 } }); return; }
    getOfficeHistory().then(setHistory).catch(() => setHistory({ records: [], stats: { total: 0, started: 0, done: 0 } }));
  }, [user]);

  const loadFillTotal = useCallback(() => {
    if (!user) { setFillTotal(0); return; }
    pageRecords({ page: 1, size: 1 }).then((j) => setFillTotal(Number((j && j.total) || 0))).catch(() => {});
  }, [user]);

  useEffect(() => { loadHistory(); }, [loadHistory]);
  useEffect(() => { loadFillTotal(); }, [loadFillTotal]);

  const goAsk = (raw) => {
    if (!requireLogin('AI 办事对话需要登录后使用')) return;
    const q = String(raw !== undefined ? raw : input).trim();
    if (!q) { toast('请先输入要办理的事项或问题'); return; }
    navigate('/teacher/office?q=' + encodeURIComponent(q));
  };

  const stats = (history && history.stats) || { total: 0, started: 0, done: 0 };

  return (
    <div>
      <div className="v2off-chat">
        <div className="v2off-chat-head">
          <div className="v2off-chat-ic"><Icon name="robot" size={18} /></div>
          <div style={{ minWidth: 0 }}>
            <div className="v2off-chat-title">AI 办事对话</div>
            <div className="v2off-chat-sub">查询政策规则、办理条件与业务系统入口</div>
          </div>
          {user && (
            <div className="v2off-chat-links">
              <button type="button" className="v2off-chat-hist" onClick={() => navigate('/teacher/office/records')}>
                <Icon name="chat" size={13} />我的咨询记录
                {stats.total > 0 ? <em>{stats.total}</em> : null}
                <Icon name="chevR" size={12} />
              </button>
              <button type="button" className="v2off-chat-hist" onClick={() => navigate('/teacher/form/records')}>
                <Icon name="doclog" size={13} />智能填报记录
                {fillTotal > 0 ? <em>{fillTotal}</em> : null}
                <Icon name="chevR" size={12} />
              </button>
            </div>
          )}
        </div>

        <div className="v2off-hall-body">
          <div className="v2off-ai-text">
            你好，我是 <b>AI 办事助手</b>。告诉我需要办理的事项，我会为你整理相关的<b>政策规则</b>、所需材料与<b>业务系统入口</b>。
          </div>
          <div className="v2off-quick">
            {QUICK_ASKS.map((q) => (
              <button type="button" key={q} className="v2off-quick-btn"
                onClick={() => goAsk(q)}>{q}</button>
            ))}
          </div>
        </div>

        <div className="v2off-compose">
          <div className="v2off-compose-row">
            <textarea className="v2t-inp-ta v2off-compose-ta" value={input} maxLength={500}
              placeholder="例如：我想处理一下我的请假信息，需要走什么流程？"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  goAsk();
                }
              }} />
            <button className="v2off-send" onClick={() => goAsk()} disabled={!input.trim()}>
              <Icon name="send" size={14} />发送
            </button>
          </div>
          <div className="v2off-compose-foot">
            <Icon name="info" size={12} />
            Enter 发送，Shift+Enter 换行 · AI 依据学校制度知识库回答，具体以主管部门最新通知为准
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- 办事结果页（#/teacher/office?q=... 或 #/teacher/office/{id}）
   像搜索结果页：顶部搜索框可继续问新问题；下方展示制度规则 + 制度依据 + 业务系统办理入口。 ---------- */
export function OfficeChatPage({ user, requireLogin, toast, onStartFill, initialId, initialQ }) {
  const navigate = useNavigate();
  const [question, setQuestion] = useState(initialQ || '');
  const [asked, setAsked] = useState(initialQ || '');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const runRef = useRef('');

  useEffect(() => {
    if (!user) return;
    window.scrollTo(0, 0);
    if (initialId) {
      const key = 'id:' + initialId;
      if (runRef.current === key) return;
      runRef.current = key;
      setLoading(true); setErr(''); setData(null);
      getOfficeGuide(initialId).then((res) => {
        setData(res);
        setAsked(res.question || '');
        setQuestion(res.question || '');
      }).catch((e) => {
        setErr((e && e.message) || '加载失败');
      }).finally(() => setLoading(false));
      return;
    }
    if (initialQ) {
      const key = 'q:' + initialQ;
      if (runRef.current === key) return;
      runRef.current = key;
      setAsked(initialQ);
      setQuestion(initialQ);
      setLoading(true); setErr(''); setData(null);
      createOfficeGuide({ scenarioKey: null, question: initialQ }).then((res) => {
        setData(res);
        runRef.current = 'id:' + res.id;
        navigate('/teacher/office/' + res.id, { replace: true });
      }).catch((e) => {
        const msg = (e && e.message) || '咨询失败，请稍后重试';
        setErr(msg);
        toast(msg);
      }).finally(() => setLoading(false));
      return;
    }
    runRef.current = '';
    setLoading(false); setErr(''); setData(null); setAsked('');
  }, [initialId, initialQ, user, tick]);

  const submit = (e) => {
    if (e) e.preventDefault();
    if (!requireLogin('AI 办事对话需要登录后使用')) return;
    if (loading) return;
    const q = question.trim();
    if (!q) { toast('请先输入要办理的事项或问题'); return; }
    if (!initialId && initialQ === q) {
      // 同一问题重新查询（如上次失败重试）
      runRef.current = '';
      setTick((t) => t + 1);
      return;
    }
    runRef.current = '';
    navigate('/teacher/office?q=' + encodeURIComponent(q));
  };

  if (!user) {
    return (
      <div className="v2-body v2t-body">
        <a className="v2t-back" onClick={() => navigate('/teacher')} role="button" tabIndex={0}>
          <Icon name="back" size={14} />返回 AI 教师工作台
        </a>
        <div className="v2-empty">AI 办事对话需要登录后使用，请先通过统一身份认证登录</div>
      </div>
    );
  }

  const goQuick = (q) => {
    runRef.current = '';
    setQuestion(q);
    navigate('/teacher/office?q=' + encodeURIComponent(q));
  };

  return (
    <div className="v2-body v2t-body">
      <div className="v2offc-top">
        <a className="v2t-back" onClick={() => navigate('/teacher')} role="button" tabIndex={0} style={{ margin: 0 }}>
          <Icon name="back" size={14} />返回 AI 教师工作台
        </a>
      </div>
      <div className="v2offc-head">
        <span className="v2offc-bar" />
        <div className="v2offc-title">AI 办事对话</div>
        <span className="v2offc-line" />
        <div className="v2offc-desc">学校制度规则与业务系统办理入口</div>
      </div>

      <form className="v2offc-search" onSubmit={submit}>
        <Icon name="search" size={17} />
        <input className="v2offc-input" value={question} maxLength={500}
          placeholder="例如：我想处理一下我的请假信息"
          onChange={(e) => setQuestion(e.target.value)} />
        <button type="submit" className="v2off-send" disabled={loading || !question.trim()}>
          {loading ? <><span className="spin" />正在查询…</> : <><Icon name="send" size={14} />发送</>}
        </button>
      </form>
      <div className="v2offc-hint">
        <Icon name="info" size={12} />
        AI 依据学校制度知识库回答 · 无法在本页直接提交，请点击回复中的「前往办理」前往对应业务系统
      </div>

      {(!asked && !loading && !err) ? (
        <div className="v2offc-empty">
          <div className="v2off-ai-text">
            你好，我是 <b>AI 办事助手</b>。告诉我需要办理的事项，我会为你整理相关政策与办理入口。
          </div>
          <div className="v2off-quick">
            {QUICK_ASKS.map((q) => (
              <button type="button" key={q} className="v2off-quick-btn" onClick={() => goQuick(q)}>{q}</button>
            ))}
          </div>
        </div>
      ) : (
        <div className="v2offc-result">
          {asked ? (
            <div className="v2offc-q">
              <span className="lbl">咨询问题</span>
              <span className="q">{asked}</span>
            </div>
          ) : null}
          {loading ? (
            <div className="v2off-load-box">
              <div className="v2off-loading-b">
                <span className="spin" />
                <span>正在检索学校制度知识库，整理相关规则与办理入口…</span>
              </div>
              <div className="v2off-genSteps">
                <span className="on">① 检索学校制度知识库</span>
                <span className="on">② 整理规则要点与制度依据</span>
                <span>③ 匹配对应业务系统入口</span>
              </div>
            </div>
          ) : err ? (
            <div className="v2off-load-box">
              <div className="v2off-ai-text" style={{ color: '#B91C1C' }}>{err}</div>
              <div style={{ marginTop: 10 }}>
                <button type="button" className="v2-btn ghost" onClick={() => { runRef.current = ''; setTick((t) => t + 1); }}>
                  <Icon name="refresh" size={13} />重试
                </button>
              </div>
            </div>
          ) : data ? (
            <Reply key={data.id} data={data} toast={toast} onStartFill={onStartFill} />
          ) : null}
        </div>
      )}
    </div>
  );
}

/* ---------- 我的咨询记录（独立页面 #/teacher/office/records） ---------- */
export function OfficeRecordsPage({ user }) {
  const navigate = useNavigate();
  const go = (p) => navigate(p);
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    setLoading(true);
    getOfficeHistory()
      .then(setHistory)
      .catch(() => setHistory({ records: [], stats: { total: 0, started: 0, done: 0 } }))
      .finally(() => setLoading(false));
  }, [user]);

  const fmt = (s) => String(s || '').replace('T', ' ').slice(0, 16);
  const stats = (history && history.stats) || { total: 0, started: 0, done: 0 };
  const records = (history && history.records) || [];

  if (!user) {
    return (
      <div className="v2-body v2t-body">
        <a className="v2t-back" onClick={() => go('/teacher')} role="button" tabIndex={0}>
          <Icon name="back" size={14} />返回 AI 教师工作台
        </a>
        <div className="v2-empty">我的咨询记录需要登录后使用，请先通过统一身份认证登录</div>
      </div>
    );
  }

  return (
    <div className="v2-body v2t-body">
      <div className="v2offc-top">
        <a className="v2t-back" onClick={() => go('/teacher')} role="button" tabIndex={0} style={{ margin: 0 }}>
          <Icon name="back" size={14} />返回 AI 教师工作台
        </a>
      </div>
      <div className="v2offc-head v2offr-head">
        <span className="v2offc-bar" />
        <div className="v2offc-title">我的咨询记录</div>
        <span className="v2offc-line" />
        <div className="v2offc-desc">按咨询时间倒序排列 · 点击任意记录可查看制度规则与办理入口</div>
        <button type="button" className="v2-btn primary v2offr-new" onClick={() => go('/teacher/office')}>
          <Icon name="plus" size={14} />发起新咨询
        </button>
      </div>

      <div className="v2offr-stats">
        <div className="v2offr-stat"><span>累计咨询</span><b>{stats.total}</b></div>
        <div className="v2offr-stat amber"><span>办理中</span><b>{stats.started}</b></div>
        <div className="v2offr-stat green"><span>已完成</span><b>{stats.done}</b></div>
      </div>

      {loading ? (
        <div className="v2offr-loading"><span className="spin" />正在加载咨询记录…</div>
      ) : records.length > 0 ? (
        <div className="v2offr-list">
          {records.map((r) => (
            <a className="v2offr-row" key={r.id} href={'#/teacher/office/' + r.id}
              onClick={(e) => { e.preventDefault(); go('/teacher/office/' + r.id); }}>
              <div className="v2offr-main">
                <div className="v2offr-top">
                  <span className="v2offr-sc">{r.scenarioTitle}</span>
                  {statusTag(r.status)}
                  {r.feedback === 1 ? <span className="v2offr-fb up"><Icon name="thumbUp" size={11} />有帮助</span> : null}
                  {r.feedback === -1 ? <span className="v2offr-fb down"><Icon name="thumbDown" size={11} />没帮助</span> : null}
                  {r.templateName
                    ? <span className="v2offr-tpl"><Icon name="doclog" size={11} />{r.templateName}</span>
                    : <span className="v2offr-tpl dim">无配套表单</span>}
                </div>
                <div className="v2offr-q">{r.question}</div>
              </div>
              <span className="v2offr-dt"><Icon name="calendar" size={12} />{fmt(r.createdAt)}</span>
              <span className="v2offr-go">查看结果<Icon name="chevR" size={13} /></span>
            </a>
          ))}
        </div>
      ) : (
        <div className="v2offr-empty">
          <span className="ic"><Icon name="chat" size={22} /></span>
          <b>暂无咨询记录</b>
          <span>暂无咨询记录，在 AI 办事对话中提问后可在这里回看</span>
          <button type="button" className="v2-btn primary" onClick={() => go('/teacher/office')}>
            <Icon name="spark" size={13} />发起新咨询
          </button>
        </div>
      )}
    </div>
  );
}

export default OfficeSection;
