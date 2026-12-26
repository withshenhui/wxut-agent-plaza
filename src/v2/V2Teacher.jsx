import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { listTemplates, uploadTemplate, deleteOwnTemplate, searchTeachers, pageRecords, getRecord, createRecord, updateRecord, deleteRecord, streamUrl, regenUrl, aiMaterial, polishFieldText, getFormMemory } from '../api/form';
import { apiBase } from '../api/request';
import { Icon, XixiLoading, Modal, confirmDialog } from './ui.jsx';
import { newsDateSuffix } from './newsDate.js';
import { OfficeSection, OfficeChatPage, OfficeRecordsPage } from './V2Office.jsx';

/* ============ AI教师工作台频道（智能填报首个工作台） ============ */
/* 交互定稿依据 docs/智能填报_原型.html（2026-11-21 用户逐轮打磨版） */

const TYPE_ICON = {
  mine: 'file-text', dep: 'users', pub: 'globe',
};

function WarnBar({ children }) {
  return (
    <div className="v2t-warn">
      <Icon name="warn" size={14} style={{ color: '#B45309', marginTop: 2, flexShrink: 0 }} />
      <div>{children}</div>
    </div>
  );
}

/* ---------- AI教师工作大厅 · 统一板式大厅 ----------
   六个板块融合在同一个卡片大厅里，用分区标题 + 分类色 + 顶部分类切换区分；
   「AI 办事」= 对话查制度规则与系统入口；「智能填报」= 独立板块，模板卡直接进入填报，
   并支持上传 PDF 模板 OCR 解析后建立可填模板。 */
const CAT_META = {
  affair: { label: 'AI 办事', color: '#2563EB', bg: '#EEF4FF' },
  fill: { label: '智能填报', color: '#0369A1', bg: '#E6F4FB' },
  teach: { label: '教学教研', color: '#7C3AED', bg: '#F3EEFF' },
  research: { label: '科研辅助', color: '#0E7490', bg: '#E6F6FA' },
  student: { label: '学生工作', color: '#B45309', bg: '#FFF4EA' },
  industry: { label: '行业动态', color: '#0B7A4B', bg: '#E2F5EC' },
};
/* modKeys 对应后台「前台功能管理」里的子模块开关（office=AI 办事，form=智能填报，各自独立开关） */
const HALL_CATS = [
  { key: 'affair', modKeys: ['office'] },
  { key: 'fill', modKeys: ['form'] },
  { key: 'teach', modKeys: ['teach'] },
  { key: 'research', modKeys: ['research'] },
  { key: 'student', modKeys: ['student'] },
  { key: 'industry', modKeys: ['industry'] },
];
/* 大厅「教学教研 / 科研辅助 / 学生工作」事项卡：不挂外部系统入口，点击问 AI 办事指引
   （制度规则与系统入口统一由 AI 办事对话结果页给出） */
const WB_CARDS = [
  { key: 'teach-task', t: '教学任务与课表', cat: 'teach', ic: 'calendar', q: '教学任务与课表怎么查？',
    d: '查看本学期教学任务、课表安排与调停课信息。' },
  { key: 'teach-grad', t: '成绩录入与分析', cat: 'teach', ic: 'grad', q: '成绩录入与分析怎么操作？',
    d: '录入课程成绩，查看班级成绩分布与统计分析。' },
  { key: 'teach-exam', t: '出题组卷与考务', cat: 'teach', ic: 'clipboard', q: '出题组卷与考务怎么安排？',
    d: '在线组卷、考试安排与考务全流程管理。' },
  { key: 'teach-res', t: '课程建设与资源', cat: 'teach', ic: 'book', q: '课程建设与教学资源怎么准备？',
    d: '建设在线课程，上传教案、课件与教学资源。' },
  { key: 'research-proj', t: '科研项目申报', cat: 'research', ic: 'flask', q: '科研项目申报怎么办理？',
    d: '查看申报通知，填报项目申报书并跟踪项目进度。' },
  { key: 'research-paper', t: '论文成果登记', cat: 'research', ic: 'bookopen', q: '论文成果登记怎么办理？',
    d: '登记论文、著作、专利等科研成果与佐证材料。' },
  { key: 'research-lit', t: '文献检索与查新', cat: 'research', ic: 'books', q: '文献检索与查新怎么办理？',
    d: '检索学术数据库、馆藏资源与科技查新服务。' },
  { key: 'research-report', t: '科研数据与报表', cat: 'research', ic: 'chart', q: '科研数据与报表怎么查？',
    d: '查看科研统计报表与数据汇总，辅助成果分析。' },
  { key: 'student-info', t: '学生信息与班级', cat: 'student', ic: 'users', q: '学生信息与班级管理怎么查？',
    d: '查看带班学生信息、班级事务与学生管理服务。' },
  { key: 'student-award', t: '评奖评优与资助', cat: 'student', ic: 'trophy', q: '评奖评优与资助怎么办理？',
    d: '办理奖学金、评优评先与困难生资助等事项。' },
  { key: 'academic-warn', t: '学业预警与帮扶', cat: 'student', ic: 'target', q: '学业预警与帮扶怎么开展？',
    d: '查看学业预警名单，开展谈话帮扶并留存记录。' },
  { key: 'student-innov', t: '双创项目与竞赛', cat: 'student', ic: 'flag', q: '双创项目与竞赛怎么申报？',
    d: '大学生创新创业项目申报、竞赛管理与成果提交。' },
];

/* ---------- P1 行业动态区块：本院系个性化信息流（/industry/feed 带token）+ 行业领域筛选 + 加载更多/换一换 ---------- */
function IndustrySection({ user, requireLogin, onNav }) {
  const PAGE = 6;
  const [feed, setFeed] = useState(null);
  const [domain, setDomain] = useState('');
  const [loading, setLoading] = useState(false);
  const [paging, setPaging] = useState(false);
  const [indAgent, setIndAgent] = useState(null);
  const fetchFeed = useCallback((dom, offset) => {
    const tk = localStorage.getItem('user_token') || localStorage.getItem('admin_token');
    const q = `limit=${PAGE}&offset=${offset || 0}${dom ? `&domain=${encodeURIComponent(dom)}` : ''}`;
    return fetch(`${apiBase}/industry/feed?${q}`, { headers: tk ? { Authorization: `Bearer ${tk}` } : {} })
      .then((r) => r.json())
      .then((j) => (j && j.data ? j.data : { cards: [], total: 0, hasMore: false, nextOffset: 0 }));
  }, []);
  useEffect(() => {
    fetch(`${apiBase}/agents?page=1&size=100`)
      .then((r) => r.json()).then((j) => {
        const recs = (j && j.data && (j.data.records || j.data.list)) || [];
        setIndAgent(recs.find((a) => a.agentType === 'native-industry') || null);
      }).catch(() => {});
  }, []);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchFeed(domain, 0)
      .then((d) => { if (alive) { setFeed(d); setLoading(false); } })
      .catch(() => { if (alive) { setFeed({ cards: [], total: 0, hasMore: false, nextOffset: 0 }); setLoading(false); } });
    return () => { alive = false; };
  }, [user && user.id, domain, fetchFeed]);
  const name = (indAgent && indAgent.name) || '行业指令智能体';
  const ask = (n) => {
    if (!requireLogin(`${name}需要登录后使用`)) return;
    if (!indAgent) return;
    onNav(`chat/${indAgent.id}?news=${n.id}`);
  };
  const openChat = () => {
    if (!requireLogin(`${name}需要登录后使用`)) return;
    if (indAgent) onNav(`chat/${indAgent.id}`);
  };
  const summarize = () => {
    if (!requireLogin(`${name}需要登录后使用`)) return;
    if (indAgent) onNav(`chat/${indAgent.id}?q=${encodeURIComponent('总结本周行业要点')}`);
  };
  const loadMore = () => {
    if (!feed || paging || !feed.hasMore) return;
    setPaging(true);
    fetchFeed(domain, feed.nextOffset || 0)
      .then((d) => {
        setFeed((prev) => {
          if (!prev) return d;
          const seen = new Set((prev.cards || []).map((c) => c.id));
          const add = (d.cards || []).filter((c) => !seen.has(c.id));
          return { ...prev, ...d, cards: [...(prev.cards || []), ...add] };
        });
      })
      .catch(() => {})
      .finally(() => setPaging(false));
  };
  const shuffle = () => {
    if (!feed || paging) return;
    const next = feed.hasMore ? feed.nextOffset : 0;
    setPaging(true);
    fetchFeed(domain, next)
      .then((d) => setFeed(d))
      .catch(() => {})
      .finally(() => setPaging(false));
  };
  const cards = (feed && feed.cards) || [];
  const domains = (feed && feed.domains) || [];
  const days = (feed && feed.days) || (domain ? 30 : 14);
  const activeDom = domain ? ((domains.find((d) => d.code === domain) || {}).name || domain) : '';
  const basis = feed && feed.basis;
  const basisText = !feed ? ''
    : domain ? `${activeDom} · 近 ${days} 天`
      : feed.personalized
        ? (() => {
          const who = basis ? [basis.collegeName, basis.major].filter(Boolean).join(' / ') : '';
          const dm = basis && basis.domainName ? ` · 主域 ${basis.domainName}` : '';
          return `${who ? `按 ${who}` : '按你的院系与专业'} 个性化${dm} · 近 ${days} 天`;
        })()
        : `全域热门 · 近 ${days} 天`;
  const updatedText = feed && feed.updatedAt ? `更新于 ${String(feed.updatedAt).slice(5, 16)}` : '';
  const countText = !feed ? '加载中…' : `${basisText}${updatedText ? ` · ${updatedText}` : ''}`;
  const m = CAT_META.industry;
  return (
    <div>
      <div className="v2t-hall-sec-head">
        <span className="v2t-hall-sec-bar" style={{ background: m.color }} />
        <div className="v2t-hall-sec-t">行业动态</div>
        <span className="v2t-hall-sec-line" />
        <span className="v2t-cnt">{countText}</span>
      </div>
      {feed && domains.length > 0 && (
        <div className="v2t-ind-filter" role="tablist" aria-label="行业领域筛选">
          <button type="button" className={`v2t-ind-fbtn${domain === '' ? ' on' : ''}`}
            onClick={() => setDomain('')} disabled={loading && domain === ''}>全部领域</button>
          {domains.map((d) => (
            <button key={d.code} type="button" className={`v2t-ind-fbtn${domain === d.code ? ' on' : ''}`}
              onClick={() => { if (domain !== d.code) setDomain(d.code); }} disabled={loading && domain === d.code}>
              {d.name}
            </button>
          ))}
        </div>
      )}
      {!feed ? <XixiLoading text="AI加载数据中" /> : (
        <div className="v2t-ind-layout">
          <div className="v2t-ind-list" style={{ opacity: loading ? 0.62 : 1, transition: 'opacity .15s' }}>
            {cards.length === 0 && (
              <div className="v2t-ind-empty">
                {domain ? `「${activeDom}」近 ${days} 天暂无动态，可切换其他领域查看。` : `近 ${days} 天暂无相关行业动态。`}
              </div>
            )}
            {cards.map((n) => (
              <div className="v2t-ind-row" key={n.id} role="button" tabIndex={0} onClick={() => ask(n)}
                onKeyDown={(e) => { if (e.key === 'Enter') ask(n); }}>
                <span className="v2t-tag blue">{n.domainName || n.domain}</span>
                <span className="t">{n.title}</span>
                <span className="m">{n.sourceName || '公开行业渠道'}{newsDateSuffix(n)}</span>
              </div>
            ))}
            {cards.length > 0 && (
              <div className="v2t-ind-foot">
                <span className="v2t-ind-total">已显示 {cards.length} / {feed.total || cards.length} 条</span>
                <div className="v2t-ind-acts">
                  {feed.hasMore && (
                    <button type="button" className="v2t-ind-morebtn" onClick={loadMore} disabled={paging}>
                      {paging ? '加载中…' : '加载更多'}
                    </button>
                  )}
                  {(feed.total || 0) > PAGE && (
                    <button type="button" className="v2t-ind-morebtn" onClick={shuffle} disabled={paging}>
                      {paging ? '换一换…' : '换一换'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="v2t-hall-card v2t-ind-entry">
            <div className="v2t-hall-card-ic" style={{ background: m.bg, color: m.color }}><Icon name="trending" size={20} /></div>
            <div className="v2t-hall-card-t">问{name}</div>
            <div className="v2t-hall-card-d">按你的学院对口行业聚合公开资讯，可查动态、政策与技术趋势，要点综述附原文链接。</div>
            <button type="button" className="v2t-ind-qa" onClick={summarize}>总结本周行业要点</button>
            <button type="button" className="v2t-hall-card-go v2t-ind-go" onClick={openChat}>
              进入对话<Icon name="chevR" size={12} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- 智能填报区块：模板卡直接进入填报 + 自定义模板上传（拖拽/点击 → OCR + 大模型解析 → 结果预览确认） ---------- */
const PV_KINDS = {
  db: { label: '数仓自动带出', cls: 'db' },
  ai: { label: 'AI 辅助起草', cls: 'ai' },
  need: { label: '本人填写', cls: 'need' },
  review: { label: '相关单位审核', cls: 'review' },
};

function FillSection({ user, requireLogin, toast, templates, onStartFill, reloadTemplates }) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadName, setUploadName] = useState('');
  const [uploadStep, setUploadStep] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState(null);
  const m = CAT_META.fill;

  // 模板列表只展示预置实模板；上传的自定义模板不追加到列表，填报结果统一在「智能填报记录」中查看/继续填报
  const fillTpls = (templates || []).filter((t) => t.source !== 'custom' && t.hasFile);
  const sorted = fillTpls.slice().sort((a, b) => {
    const ra = (a.source === 'preset' && a.hasFile) ? 0 : 1;
    const rb = (b.source === 'preset' && b.hasFile) ? 0 : 1;
    return ra - rb || (b.id || 0) - (a.id || 0);
  });

  const goFill = (t) => {
    if (!requireLogin('智能填报需要登录后使用')) return;
    if (onStartFill) onStartFill(t.id);
  };

  const pickFile = () => {
    if (!requireLogin('智能填报需要登录后使用')) return;
    if (uploading) return;
    if (fileRef.current) {
      fileRef.current.value = '';
      fileRef.current.click();
    }
  };

  const handleFile = (f) => {
    if (!f) return;
    if (!requireLogin('智能填报需要登录后使用')) return;
    if (uploading) return;
    const lower = (f.name || '').toLowerCase();
    if (!/\.(pdf|docx|xlsx)$/.test(lower)) { toast('仅支持 PDF / Word / Excel 模板文件'); return; }
    if (f.size > 20 * 1024 * 1024) { toast('单个模板文件不超过 20MB'); return; }
    setUploading(true);
    setUploadName(f.name);
    setUploadStep(0);
    const timer = setTimeout(() => setUploadStep(1), 2200);
    uploadTemplate(f, f.name.replace(/\.[^.]+$/, ''))
      .then((res) => {
        if (!res || !res.id) throw new Error('模板解析失败');
        setPreview(res);
        if (reloadTemplates) reloadTemplates();
      })
      .catch((err) => toast('模板解析失败：' + (err.message || '请确认文件包含可识别的表格栏目')))
      .finally(() => {
        clearTimeout(timer);
        setUploading(false);
        setUploadName('');
        setUploadStep(0);
        if (fileRef.current) fileRef.current.value = '';
      });
  };

  const onFile = (e) => {
    const f = e.target.files && e.target.files[0];
    handleFile(f);
  };

  const onDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (uploading) return;
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    setDragOver(true);
  };
  const onDragLeave = (e) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false);
  };
  const onDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (uploading) return;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
  };

  const closePreview = (del) => {
    const p = preview;
    setPreview(null);
    if (del && p && p.id) deleteOwnTemplate(p.id).catch(() => {});
  };
  const reupload = () => {
    closePreview(true);
    setTimeout(() => pickFile(), 0);
  };
  const confirmPreview = () => {
    const p = preview;
    if (!p) return;
    setPreview(null);
    if (onStartFill) onStartFill(p.id);
  };

  return (
    <div>
      <div className="v2t-hall-grid">
        {templates === null && (
          <div className="v2f-load-hint">模板加载中…</div>
        )}
        {sorted.map((t) => (
          <a className="v2t-hall-card v2f-card v2tip" key={t.id}
            href={`#/teacher/form/${t.id}/2`}
            data-tip={t.description || `共 ${t.fieldCount || 0} 项字段，点击直接进入填报`}
            onClick={(e) => { e.preventDefault(); goFill(t); }}>
            <div className="v2t-hall-card-ic" style={{ background: m.bg, color: m.color }}>
              <Icon name="doclog" size={20} />
            </div>
            <div className="v2t-hall-card-t">{t.name}</div>
            <div className="v2t-hall-card-d v2f-desc">{t.description || `共 ${t.fieldCount || 0} 项字段，点击直接进入填报`}</div>
            <div className="v2f-meta">
              {t.source === 'custom'
                ? <span className="v2f-tag custom">自定义 · {String(t.fileType || '模板').toUpperCase()}</span>
                : <span className="v2f-tag preset">预置模板</span>}
              <span className="v2f-tag">{t.fieldCount || 0} 项字段</span>
            </div>
            <span className="v2t-hall-card-go" style={{ color: m.color }}>进入填报<Icon name="chevR" size={12} /></span>
          </a>
        ))}

        <div className={`v2t-hall-card v2f-upload v2tip${uploading ? ' busy' : ''}${dragOver ? ' dragover' : ''}`} role="button" tabIndex={0}
          data-tip={uploading
            ? 'OCR 识别表格栏目并由大模型分析填写方式，解析完成后先预览确认再进入填报'
            : '拖拽或点击上传 PDF、Word 或 Excel 模板，OCR + 大模型解析栏目后先预览确认再进入填报'}
          onClick={pickFile}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickFile(); } }}
          onDragEnter={(e) => { e.preventDefault(); if (!uploading) setDragOver(true); }}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}>
          <div className="v2t-hall-card-ic v2f-upload-ic">
            {uploading ? <span className="v2f-spin"><Icon name="refresh" size={20} /></span> : <Icon name="plus" size={20} />}
          </div>
          <div className="v2t-hall-card-t">{uploading ? '正在解析模板…' : dragOver ? '松开即可上传' : '自定义模板'}</div>
          <div className="v2t-hall-card-d v2f-desc">
            {uploading
              ? (uploadStep === 0
                ? `① OCR 识别「${uploadName}」的表格栏目…`
                : `② 大模型分析「${uploadName}」各栏目的填写方式…`)
              : dragOver
                ? '松开鼠标上传文件，OCR 识别 + 大模型分析后预览确认'
                : '拖拽或点击上传 PDF（也支持 Word / Excel），OCR + 大模型解析后预览确认再填报'}
          </div>
          <div className="v2f-meta"><span className="v2f-tag custom">PDF · OCR + 大模型</span></div>
          <span className="v2t-hall-card-go" style={{ color: m.color }}>
            {uploading ? '解析中，请稍候…' : '上传文件'}<Icon name="chevR" size={12} />
          </span>
          <input ref={fileRef} type="file" accept=".pdf,.docx,.xlsx,application/pdf" style={{ display: 'none' }} onChange={onFile} />
        </div>
      </div>

      {preview && (
        <Modal title="模板解析完成" width={720} onClose={() => closePreview(false)}
          footer={(
            <>
              <button type="button" className="v2-btn ghost" onClick={() => closePreview(true)}>取消</button>
              <button type="button" className="v2-btn ghost" onClick={reupload}>重新上传</button>
              <button type="button" className="v2-btn" onClick={confirmPreview}>确认进入填报</button>
            </>
          )}>
          <div className="v2f-pv-head">
            <div className="v2f-pv-file">
              <Icon name="doclog" size={16} />
              <b>{preview.name}</b>
              <span>{String(preview.fileType || '').toUpperCase()}</span>
            </div>
            <div className="v2f-pv-sub">已通过 OCR 识别并由大模型完成栏目语义分析，共识别 <b>{preview.fieldCount || 0}</b> 个栏目。确认无误后将按以下方式辅助填写：</div>
          </div>
          <div className="v2f-pv-stats">
            <span className="v2f-pv-stat db">数仓自动带出 <b>{preview.dbCount || 0}</b></span>
            <span className="v2f-pv-stat ai">AI 辅助起草 <b>{preview.aiCount || 0}</b></span>
            <span className="v2f-pv-stat need">本人填写 <b>{preview.needCount || 0}</b></span>
            <span className="v2f-pv-stat review">相关单位审核 <b>{preview.reviewCount || 0}</b></span>
          </div>
          {Array.isArray(preview.fields) && preview.fields.length > 0 && (
            <div className="v2f-pv-fields">
              {preview.fields.map((f, i) => {
                const k = PV_KINDS[f.src] || PV_KINDS.need;
                return (
                  <div className="v2f-pv-row" key={i}>
                    <span className={`v2f-pv-tag ${k.cls}`}>{k.label}</span>
                    <div className="v2f-pv-txt">
                      <b>{f.label}</b>
                      {f.hint ? <span>{f.hint}</span> : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="v2f-pv-note">自定义模板不会加入模板列表；填报进度与结果可在「智能填报记录」中查看，并继续填报或导出。</div>
        </Modal>
      )}
    </div>
  );
}

/* ---------- 频道首页：统一板式大厅 ---------- */
export function TeacherHome({ user, requireLogin, toast, openWizard, onStartFill, onNav, resolved }) {
  const navigate = useNavigate();
  const [cat, setCat] = useState('all');
  const [templates, setTemplates] = useState(null);   // 智能填报模板（与办事事项融合成同一张大厅卡片）

  // 大厅模块由后台注册表驱动：停用的模块不展示，开关即生效
  const mods = (resolved && resolved.byKey && resolved.byKey['teacher'] && resolved.byKey['teacher'].children) || null;
  const modOn = (key) => { if (!mods) return true; const m = mods.find((x) => x.key === key); return !m || m.enabled !== false; };
  const catOn = (c) => c.modKeys.some(modOn);
  const catsShown = HALL_CATS.filter(catOn);

  const loadTemplates = useCallback(() => {
    return listTemplates().then(setTemplates).catch(() => setTemplates([]));
  }, []);
  useEffect(() => { loadTemplates(); }, [loadTemplates]);

  const countOf = (key) => {
    if (key === 'affair' || key === 'industry') return null;
    if (key === 'fill') {
      if (!templates) return null;
      return templates.filter((t) => t.source !== 'custom' && t.hasFile).length;
    }
    return WB_CARDS.filter((x) => x.cat === key).length;
  };

  const show = (key) => cat === 'all' || cat === key;
  const extraCatLabels = catsShown.filter((c) => ['teach', 'research', 'student'].includes(c.key)).map((c) => CAT_META[c.key].label);
  const officeOn = modOn('office');

  /* 事项卡：去掉外部系统入口，统一问 AI 办事指引（制度规则 + 系统入口由结果页给出） */
  const askCard = (x) => {
    if (!requireLogin('AI 办事指引需要登录后使用')) return;
    navigate('/teacher/office?q=' + encodeURIComponent(x.q || x.t));
  };
  return (
    <div className="v2-body v2t-body">
      <div className="v2t-chan-head">
        <div className="v2t-kicker">TEACHER AI SERVICE HALL</div>
        <h1>AI 教师工作台</h1>
        <div className="v2t-sub">{officeOn
          ? <>AI 办事对话：说出要办的事，先查制度规则、再给系统入口；智能填报表单直接在线填报，支持上传 PDF 模板 OCR 解析{extraCatLabels.length ? ` · ${extraCatLabels.join('、')}一键咨询` : ''} · 面向全校教职工</>
          : <>智能填报表单直接在线填报，支持上传 PDF 模板 OCR 解析 · 面向全校教职工</>}
        </div>
      </div>
      <div className="v2t-dash">
        {/* 分类切换：同一大厅内保持板块可区分、可筛选 */}
        <div className="v2t-hall-tabs" role="tablist">
          <button type="button" className={`v2t-hall-tab${cat === 'all' ? ' on' : ''}`}
            style={{ '--tab-c': '#4A6CF7', '--tab-bg': 'var(--el-primary-l9)' }} onClick={() => setCat('all')}>
            <span className="v2t-hall-dot" style={{ background: '#4A6CF7' }} />全部
          </button>
          {catsShown.map((c) => {
            const m = CAT_META[c.key];
            const cnt = countOf(c.key);
            return (
              <button key={c.key} type="button" role="tab" aria-selected={cat === c.key}
                className={`v2t-hall-tab${cat === c.key ? ' on' : ''}`}
                style={{ '--tab-c': m.color, '--tab-bg': m.bg }} onClick={() => setCat(c.key)}>
                <span className="v2t-hall-dot" style={{ background: m.color }} />{m.label}
                {cnt != null ? <em>{cnt}</em> : null}
              </button>
            );
          })}
        </div>

        {/* ① AI 办事：对话查制度规则与系统入口 */}
        {show('affair') && catsShown.some((c) => c.key === 'affair') && (
          <section className="v2t-hall-sec">
            <div className="v2t-hall-sec-head">
              <span className="v2t-hall-sec-bar" style={{ background: CAT_META.affair.color }} />
              <div className="v2t-hall-sec-t">AI 办事</div>
              <span className="v2t-hall-sec-line" />
              <span className="v2t-cnt">政策规则、办理材料与业务系统入口</span>
            </div>
            <OfficeSection user={user} requireLogin={requireLogin} toast={toast} />
          </section>
        )}

        {/* ② 智能填报：独立板块，模板卡直接进入填报 + 自定义模板上传（PDF OCR 解析） */}
        {show('fill') && catsShown.some((c) => c.key === 'fill') && (
          <section className="v2t-hall-sec" data-sec="fill">
            <div className="v2t-hall-sec-head">
              <span className="v2t-hall-sec-bar" style={{ background: CAT_META.fill.color }} />
              <div className="v2t-hall-sec-t">智能填报</div>
              <span className="v2t-hall-sec-line" />
              <span className="v2t-cnt">选择模板直接进入填报 · 数仓字段自动带出 · 上传 PDF 模板 OCR 解析</span>
              {user && (
                <button type="button" className="v2off-chat-hist" onClick={() => navigate('/teacher/form/records')}>
                  <Icon name="doclog" size={13} />智能填报记录<Icon name="chevR" size={12} />
                </button>
              )}
            </div>
            <FillSection user={user} requireLogin={requireLogin} toast={toast}
              templates={templates} onStartFill={onStartFill} reloadTemplates={loadTemplates} />
          </section>
        )}

        {/* ② 教学教研 / 科研辅助 / 学生工作：同版式事项卡，点击问 AI 办事指引（不再挂外部系统入口） */}
        {catsShown.filter((c) => ['teach', 'research', 'student'].includes(c.key)).filter((c) => show(c.key)).map((c) => {
          const m = CAT_META[c.key];
          const items = WB_CARDS.filter((x) => x.cat === c.key);
          return (
            <section key={c.key} className="v2t-hall-sec">
              <div className="v2t-hall-sec-head">
                <span className="v2t-hall-sec-bar" style={{ background: m.color }} />
                <div className="v2t-hall-sec-t">{m.label}</div>
                <span className="v2t-hall-sec-line" />
                <span className="v2t-cnt">{items.length} 个事项</span>
              </div>
              <div className="v2t-hall-grid">
                {items.map((x) => (
                  <a className="v2t-hall-card" key={x.t}
                    href={`#/teacher/office?q=${encodeURIComponent(x.q || x.t)}`}
                    onClick={(e) => { e.preventDefault(); askCard(x); }}>
                    <div className="v2t-hall-card-ic" style={{ background: m.bg, color: m.color }}><Icon name={x.ic} size={20} /></div>
                    <div className="v2t-hall-card-t">{x.t}</div>
                    <div className="v2t-hall-card-d">{x.d}</div>
                    <span className="v2t-hall-card-go" style={{ color: m.color }}><Icon name="chevR" size={12} /></span>
                  </a>
                ))}
              </div>
            </section>
          );
        })}

        {/* ③ 行业动态 */}
        {show('industry') && catsShown.some((c) => c.key === 'industry') && (
          <section className="v2t-hall-sec">
            <IndustrySection user={user} requireLogin={requireLogin} onNav={onNav} />
          </section>
        )}
      </div>
    </div>
  );
}

/* ---------- 四步向导 ---------- */
const MATERIAL_IDS = ['matJi', 'matDe', 'matNeng', 'matQin', 'matLian', 'matQt'];
const SUMMARY_KEY = 'summary1';
/** 「需手动确认」中的下拉型字段与其选项（默认取首项，必须与界面显示一致地落库） */
const NEED_SELECT = { '政治面貌': ['党员', '群众', '民主党派'], '岗位类别': ['专业技术', '管理', '工勤'] };
/** 官方原版式文档标题（无映射则直接用模板名） */
const DOC_TITLES = { '年度考核登记表': '江苏省事业单位工作人员年度考核登记表', '横向项目立项申请表': '无锡职业技术大学横向项目立项申请表' };
/** 字段分组标题（g1 作为表头块不单列标题） */
const GROUP_TITLES = { g2: '学历与学位', g3: '科研业绩', g4: '教学情况', g5: '年度考核', g6: '述职与规划', hx1: '项目与负责人信息', hx2: '承诺与审批' };
/** 自定义模板长文本/意见栏位（整行展示与多行输入） */
const isWideField = (f) => !!f && (f.wide || /(内容|目标|成果|意见|计划|规划|总结|述职|理由|说明|审核|评语|鉴定|情况|经历|简介|综述|概述|建议)/.test(f.label || ''));
/** 字段选项：优先使用模板字段自带的 options（预置实模板），兼容旧的写死下拉 */
const fieldOptions = (f) => (f && Array.isArray(f.options) && f.options.length ? f.options : (NEED_SELECT[f && f.label] || null));
const pad2 = (n) => String(n).padStart(2, '0');
const toCnDate = (iso) => {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(iso || '');
  return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : '';
};
const parseRange = (val) => {
  const m = /^(\d{4})年(\d{1,2})月(\d{1,2})日\s*——\s*(?:(\d{4})年(\d{1,2})月(\d{1,2})日)?/.exec(val || '');
  if (!m) return ['', ''];
  const iso = (y, mo, d) => `${y}-${pad2(mo)}-${pad2(d)}`;
  return [iso(m[1], m[2], m[3]), m[4] ? iso(m[4], m[5], m[6]) : ''];
};
const joinRange = (a, b) => {
  if (!a && !b) return '';
  const left = toCnDate(a) || a || '';
  const right = toCnDate(b) || b || '';
  return `${left} —— ${right}`;
};

/* 项目起止时间：两个日期输入，合成原版式「XXXX年X月X日 —— XXXX年X月X日」 */
function DateRangeInput({ value, onChange }) {
  const [st, en] = parseRange(value);
  return (
    <div className="v2t-range">
      <input type="date" className="v2t-inp" value={st} onChange={(e) => onChange(joinRange(e.target.value, en))} />
      <span>至</span>
      <input type="date" className="v2t-inp" value={en} onChange={(e) => onChange(joinRange(st, e.target.value))} />
    </div>
  );
}

/* ---------- 横向项目立项申请表：1:1 复刻原版式表格（8 列栅格 / 11 行，行列与合并均与原 docx 一致） ---------- */
function HxDoc({ fields }) {
  const val = (label) => { const f = (fields || []).find((x) => x && x.label === label); return (f && f.val) || ''; };
  const ph = (label, kind) => val(label) || <span className="doc-empty">{kind}</span>;
  const box = (on) => <span className="hx-box">{on ? '\u2611' : '\u2610'}</span>;
  const cat = val('合同类别');
  const equip = val('设备资源使用情况');
  const range = val('项目起止时间');
  const CATS = ['技术开发', '技术服务', '技术咨询', '技术转让', '技术许可'];
  const EQUIPS = ['使用学校重大设备或教学资源（指使用单台价值二十万元及以上的设备、设施）', '使用学校普通实验实训设备或教学资源', '其他'];
  const sign = (who, datePad) => (
    <>
      <div className="hx-blank" />
      <div className="hx-sign" style={{ paddingLeft: '32%' }}>{who}</div>
      <div className="hx-blank" />
      <div className="hx-sign" style={{ paddingLeft: datePad }}>年&nbsp;&nbsp;&nbsp;&nbsp;月&nbsp;&nbsp;&nbsp;&nbsp;日</div>
    </>
  );
  return (
    <div className="v2t-doc hx">
      <div className="hx-attach">附件2：</div>
      <div className="d-title">无锡职业技术大学横向项目立项申请表</div>
      <table className="doc-tbl hx-tbl"><colgroup>
        {[22.585, 14.518, 16.122, 9.944, 4.847, 16.122, 1.616, 14.246].map((w, i) => <col key={i} style={{ width: w + '%' }} />)}
      </colgroup><tbody>
        <tr style={{ height: 27 }}><td className="lb">项目名称</td><td colSpan={7}>{ph('项目名称', '（待填写）')}</td></tr>
        <tr style={{ height: 30 }}><td className="lb">合作单位</td><td colSpan={3}>{ph('合作单位', '（待填写）')}</td><td className="lb" colSpan={3}>合同金额（万元）</td><td>{ph('合同金额（万元）', '（待填写）')}</td></tr>
        <tr style={{ height: 30 }}><td className="lb">项目负责人</td><td>{ph('项目负责人', '—')}</td><td className="lb">联系方式</td><td colSpan={2}>{ph('联系方式', '—')}</td><td className="lb">所在部门</td><td colSpan={2}>{ph('所在部门', '—')}</td></tr>
        <tr style={{ height: 31 }}><td className="lb">合同类别</td>
          <td>{CATS[0]}{box(cat === CATS[0])}</td>
          <td>{CATS[1]}{box(cat === CATS[1])}</td>
          <td colSpan={2}>{CATS[2]}{box(cat === CATS[2])}</td>
          <td>{CATS[3]}{box(cat === CATS[3])}</td>
          <td colSpan={2}>{CATS[4]}{box(cat === CATS[4])}</td>
        </tr>
        <tr style={{ height: 30 }}><td className="lb">项目起止时间</td><td colSpan={7}>{range || <span className="doc-empty">（待填写）</span>}</td></tr>
        <tr style={{ height: 66 }}><td className="lb">设备资源<br />使用情况</td><td colSpan={7} className="hx-equip">
          {EQUIPS.map((o) => <div key={o}>{o}{box(equip === o)}</div>)}
        </td></tr>
        <tr style={{ height: 102 }}><td className="lb">项目负责人</td><td colSpan={7} className="hx-pledge">
          <div className="hx-pledge-t">本人承诺项目经费预算、审批、报销、结题等环节严格执行学校的规章制度和合同约定的条款。</div>
          {sign('项目负责人（签字）：', '50%')}
        </td></tr>
        <tr style={{ height: 74 }}><td className="lb">所在部门意见</td><td colSpan={7}>{sign('负责人（签章）：', '53%')}</td></tr>
        <tr style={{ height: 80 }}><td className="lb">科技产业处<br />意见</td><td colSpan={7}>{sign('负责人（签章）：', '53%')}</td></tr>
        <tr style={{ height: 89 }}><td className="lb">分管校领导审批（50万元以上）</td><td colSpan={7}>{sign('分管校领导（签字）：', '50%')}</td></tr>
        <tr style={{ height: 72 }}><td className="lb">校长审批<br />（100万元以上）</td><td colSpan={7}>{sign('校长（签字）：', '50%')}</td></tr>
      </tbody></table>
      <div className="hx-note">说明：办理横向项目合同盖章时需附本表及科技合同一并存档。</div>
    </div>
  );
}

/* ---------- 纸面预览：按所选模板的字段分组动态渲染（step3 起草中 / step4 导出预览 共用） ---------- */
function PreviewDoc({ tpl, fields, summary, khnf, streaming, withOpinions }) {
  if (!tpl) return null;
  const src = (fields && fields.length) ? fields : (tpl.fields || []);
  // 起草流式阶段 fields 按索引写入可能稀疏（含空洞）→ 必须过滤掉空项，否则读 f.g 抛错
  const vis = src.filter((f) => f && f.g !== 'gm' && f.g !== 'g0' && f.label !== '考核年度');
  const groups = [];
  if (tpl.source === 'custom') {
    // 自定义模板：完全按 OCR 识别到的字段顺序展示，不套用预置分组标题
    groups.push({ g: 'custom', items: vis });
  } else {
    vis.forEach((f) => {
      const g = f.g || 'g1';
      let grp = groups.find((x) => x.g === g);
      if (!grp) { grp = { g, items: [] }; groups.push(grp); }
      grp.items.push(f);
    });
  }
  const isKhDoc = tpl.name === '年度考核登记表';
  const isHxDoc = tpl.name === '横向项目立项申请表';
  if (isHxDoc) return <HxDoc fields={vis} />;
  const valOf = (f) => (f.key === SUMMARY_KEY && summary) || f.val || '';
  const rows = [];
  groups.forEach((grp) => {
    const isSummaryGrp = grp.items.some((f) => f.key === SUMMARY_KEY);
    const title = isSummaryGrp ? '本人总结' : (GROUP_TITLES[grp.g] || '');
    if (title) rows.push({ t: 'head', title });
    let buf = [];
    const flush = () => { if (buf.length) { rows.push({ t: 'pair', items: buf }); buf = []; } };
    grp.items.forEach((f) => {
      const full = f.src === 'ai' || isWideField(f) || !!f.input || f.role === 'review' || f.label === '项目名称' || f.label === '合作单位';
      if (full) { flush(); rows.push({ t: 'full', f }); }
      else { buf.push(f); if (buf.length >= 3) flush(); }
    });
    flush();
  });
  return (
    <div className={`v2t-doc${isHxDoc ? ' hx' : ''}`}>
      <div className="d-title">{DOC_TITLES[tpl.name] || tpl.name}</div>
      {isKhDoc && <div className="d-sub">（{khnf ? `${khnf}年度` : '年度分析中'}）</div>}
      {isKhDoc && <div className="d-unit">单　位：无锡职业技术大学</div>}
      <table className="doc-tbl"><tbody>
        {rows.map((r, i) => {
          if (r.t === 'head') return <tr key={i}><td className="grp" colSpan={6}>{r.title}</td></tr>;
          if (r.t === 'full') {
            const f = r.f; const v = valOf(f);
            const ai = f.src === 'ai';
            return <tr key={i} className="full-row"><td className="lb">{f.label}</td><td className="full" colSpan={5}>
              <div className="doc-full">{v || <span className="doc-empty">{ai ? (streaming ? '锡锡正在起草…' : '（待生成）') : f.role === 'review' ? '（线下签署）' : (f.src === 'need' ? (fieldOptions(f) ? '（待选择）' : '（待填写）') : '—')}</span>}</div>
            </td></tr>;
          }
          const cells = [];
          r.items.forEach((f) => {
            cells.push(<td className="lb" key={`${f.label}-l`}>{f.label}</td>);
            cells.push(<td className="vl" key={`${f.label}-v`}>{valOf(f)}</td>);
          });
          while (cells.length < 6) { const k = `pad${cells.length}`; cells.push(<td className="lb" key={`${k}l`} />, <td className="vl" key={`${k}v`} />); }
          return <tr key={i}>{cells}</tr>;
        })}
      </tbody></table>
      {tpl.source !== 'custom' && isKhDoc && <div className="doc-sign">本人签名：</div>}
      {isHxDoc && (
        <div className="v2t-doc-note" style={{ marginTop: 8 }}>承诺与审批意见区由相关负责人线下手写签署，导出后填写。</div>
      )}
      {withOpinions && (
        <table className="doc-op"><tbody>
          {['主管领导评鉴意见', '考核委员会（小组）审核意见', '单位负责人意见', '本人意见', '未确定等次或其他情况说明'].map((o) => (
            <tr key={o}><td className="op-lb">{o}</td><td className="op-bd">（线下签署）</td></tr>
          ))}
        </tbody></table>
      )}
    </div>
  );
}

export function FormWizard({ user, toast, onExit, openRecordId, initialTplId, initialStep }) {
  const navigate = useNavigate();
  const [step, setStep] = useState(initialStep >= 1 && initialStep <= 4 ? initialStep : 1);
  const [templates, setTemplates] = useState(null);
  const [tplId, setTplId] = useState(null);
  const [need, setNeed] = useState({});
  const [mats, setMats] = useState({});
  const [record, setRecord] = useState(null);
  const [fields, setFields] = useState([]);
  const [stages, setStages] = useState({});
  const [logLines, setLogLines] = useState([]);
  const [summary, setSummary] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [aiBusy, setAiBusy] = useState('');
  const [polishing, setPolishing] = useState('');
  const [askDraft, setAskDraft] = useState(null);   // 该栏目已有内容时，统一弹窗二次确认（替代 window.confirm）
  const [memPrefill, setMemPrefill] = useState({}); // 由「记忆」预填的素材字段（key→true），可一键清除
  const [saveState, setSaveState] = useState(''); // '' | dirty | saving | saved
  const esRef = useRef(null);
  const logRef = useRef(null);
  const fieldsRef = useRef(null);
  const initTplRef = useRef(initialTplId);   // 地址栏带入的模板（仅用于首选定）
  const pfRef = useRef(null);
  const matsRef = useRef({});
  const editSigRef = useRef(null);
  const [parsing, setParsing] = useState(false);
  const [parseRes, setParseRes] = useState(null);

  /** 切换步骤并同步地址栏 #/teacher/form/{模板id}/{步骤}[/记录id]（记录段让刷新/分享可恢复数据） */
  const goStep = (n, tplOverride) => {
    setStep(n);
    const t = tplOverride != null ? tplOverride : tplId;
    try { navigate('/teacher/form/' + (t || 0) + '/' + n + (record && record.id ? '/' + record.id : ''), { replace: true }); } catch (e) { /* noop */ }
  };
  const parseUpload = async (fileList) => {
    const f = fileList && fileList[0];
    if (!f) return;
    if (!record || !record.id) { toast('请先完成填报生成记录后再上传'); return; }
    const lower = (f.name || '').toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.xlsx') && !lower.endsWith('.docx')) { toast('仅支持 PDF / Word / Excel 文件'); return; }
    setParsing(true); setParseRes(null);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const token = localStorage.getItem('user_token');
      const r = await fetch(`${apiBase}/form/records/${record.id}/parse-upload`, {
        method: 'POST', body: fd, headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.code !== 200) throw new Error(j.message || '解析失败');
      const rj = await getRecord(record.id);
      setRecord(rj); setFields(rj.fields || []);
      setParseRes(j.data || {});
      toast(`已从文件中回填 ${(j.data && j.data.count) || 0} 项空白字段`);
    } catch (e) {
      toast(e.message || '解析失败');
    } finally { setParsing(false); }
  };

  /* 打开已有记录：恢复数据并直达对应步骤；地址栏带上模板与记录段（刷新可直接恢复） */
  useEffect(() => {
    if (!openRecordId) return;
    getRecord(openRecordId).then((r) => {
      if (!r) { toast('记录不存在'); onExit(); return; }
      setRecord(r);
      setTplId(r.templateId);
      setFields(r.fields || []);
      setSummary((r.fields || []).find((f) => f.key === SUMMARY_KEY)?.val || '');
      const target = initialStep && initialStep >= 2 && initialStep <= 4 ? initialStep : 4;
      // URL 直接写完整三段（tplId state 此时未更新，闭包里是旧值——曾致 /0/4 错误地址）
      try { navigate('/teacher/form/' + (r.templateId || 0) + '/' + target + '/' + openRecordId, { replace: true }); } catch (e) { /* noop */ }
      setStep(target);
    }).catch((e) => { toast(e.message || '加载记录失败'); onExit(); });
    return () => { if (esRef.current) esRef.current.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRecordId]);

  /* 记录 id 就绪后补地址栏记录段（step2 落库即生效，之后任何一步刷新都可恢复） */
  useEffect(() => {
    if (!record || !record.id) return;
    try {
      const seg = location.hash.split('/');
      const cur = seg[seg.length - 1];
      if (String(cur) !== String(record.id)) {
        navigate('/teacher/form/' + (tplId || 0) + '/' + step + '/' + record.id, { replace: true });
      }
    } catch (e) { /* noop */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record && record.id]);

  useEffect(() => {
    // 模板目录（首页直接选表进入时，由下方 effect 应用选中态）
    listTemplates().then(setTemplates).catch((e) => toast('模板加载失败：' + e.message));
  }, [toast]);

  // 首页/深链带模板进入（#/teacher/form/{模板id}/{步骤}）：模板目录就绪后应用为选中态（仅新建填报）
  useEffect(() => {
    if (openRecordId || tplId) return;
    const want = initTplRef.current;
    if (want && templates && templates.some((t) => t.id === want)) setTplId(want);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates, openRecordId]);

  useEffect(() => { matsRef.current = mats; });

  // 记忆预填（User Memory → Smart Prefill）：选定模板后（新建填报，非编辑记录），把本人上次在本模板填写的内容带入空字段
  useEffect(() => {
    if (!tplId || openRecordId) return;
    let alive = true;
    getFormMemory(tplId).then((list) => {
      if (!alive || !Array.isArray(list) || !list.length) return;
      const byKey = {};
      list.forEach((x) => { if (x && x.key && x.value) byKey[x.key] = x.value; });
      const cur = matsRef.current || {};
      const next = { ...cur };
      const hit = {};
      Object.keys(byKey).forEach((k) => { if (!String(next[k] || '').trim()) { next[k] = byKey[k]; hit[k] = true; } });
      if (Object.keys(hit).length) {
        setMats(next);
        setMemPrefill((p) => ({ ...p, ...hit }));
      }
      setNeed((nd) => {
        const n = { ...nd };
        list.forEach((x) => { if (x && x.label && x.value && !String(n[x.label] || '').trim()) n[x.label] = x.value; });
        return n;
      });
    }).catch(() => {});
    return () => { alive = false; };
  }, [tplId, openRecordId, toast]);

  const tpl = (templates || []).find((t) => t.id === tplId) || null;
  const khnf = ((record && record.fields) || fields).find((x) => x.key === '_khnf')?.val || '';
  const matFields = (tpl?.fields || []).filter((f) => f.src === 'material');
  const needFields = (tpl?.fields || []).filter((f) => f.src === 'need');
  const dbFields = (tpl?.fields || []).filter((f) => f.src === 'db');
  const aiFields = (tpl?.fields || []).filter((f) => f.src === 'ai');
  const isCustom = tpl?.source === 'custom';
  const isKhDoc = tpl?.name === '年度考核登记表';
  const hasSummary = (tpl?.fields || []).some((f) => f.key === SUMMARY_KEY);
  const fkey = (f) => f.key || f.label;
  const isReviewField = (f) => f.role === 'review' || /意见|审核|审批|评语|鉴定|签字|签名|盖章|评价/.test(f.label || '') || (f.hint || '').includes('由相关单位');
  const manualFields = needFields.filter((f) => !isReviewField(f));
  const reviewFields = needFields.filter(isReviewField);

  const matStat = (f) => {
    const v = (mats[f.key] || '').trim();
    const required = (f.hint || '').includes('必填');
    if (required) return v ? { cls: 'filled', t: `已填 ${v.length} 字` } : { cls: 'empty', t: '必填' };
    return v ? { cls: 'filled', t: `已填 ${v.length} 字` } : { cls: 'opt', t: '选填' };
  };

  const runAiMaterial = async (f, cur) => {
    setAiBusy(f.key);
    try {
      const r = await aiMaterial(f.key, f.label, cur, tplId);
      const text = (r && r.text) || '';
      if (!text) { toast('AI 未返回内容，请手动填写'); return; }
      setMats((m) => ({ ...m, [f.key]: cur ? cur + '\n' + text : text }));
      toast('AI 已生成要点，请核对修改后使用');
    } catch (e) {
      toast(e.message || 'AI 填写失败');
    } finally { setAiBusy(''); }
  };
  const doAiMaterial = async (f) => {
    if (!requireLoginAi()) return;
    if (aiBusy) { toast('AI 正在起草中，请稍候'); return; }
    const cur = (mats[f.key] || '').trim();
    if (cur) { setAskDraft({ f, cur }); return; }   // 已有内容 → 统一弹窗二次确认
    runAiMaterial(f, cur);
  };
  const requireLoginAi = () => !!user;

  /** 选择模板：同步地址栏 #/teacher/form/{模板id}/{步骤} */
  const selectTpl = (id) => {
    setTplId(id);
    navigate('/teacher/form/' + id + '/' + step, { replace: true });
  };

  const startFill = async () => {
    const ji = matFields.find((f) => (f.hint || '').includes('必填'));
    if (ji && !(mats[ji.key] || '').trim()) { toast(`「${ji.label}」为必填素材，请至少提供一条`); return; }
    // 配置驱动的必填校验（仅字段显式声明 req 的预置实模板生效）
    for (const f of manualFields) {
      const opts = fieldOptions(f);
      const val = (need[f.label] || (opts ? opts[0] : '') || '').trim();
      if (f.req && !val) { toast(`请填写「${f.label}」`); return; }
      if (f.input === 'daterange' && f.req) {
        const [a, b] = parseRange(val);
        if (!a || !b) { toast('请选择「' + f.label + '」的开始与结束日期'); return; }
        if (a > b) { toast('「' + f.label + '」结束日期不能早于开始日期'); return; }
      }
      if (f.input === 'number' && f.req && !(Number(val) > 0)) { toast('「' + f.label + '」请填写大于 0 的数字'); return; }
    }
    try {
      const allFields = (tpl.fields || []).map((f) => {
        const aiVal = f.src === 'ai' ? (mats[fkey(f)] || '') : '';
        const opts = fieldOptions(f);
        return {
          ...f,
          val: f.src === 'material' ? (mats[f.key] || '')
            : f.src === 'ai' ? aiVal
            : f.src === 'need' ? (need[f.label] || (opts ? opts[0] : ''))
              : '',
          // 用户已写/AI润色过的 AI 栏位：流水线不再重写，保留用户确认后的内容
          ...(f.src === 'ai' && aiVal.trim() ? { edited: true } : {}),
        };
      });
      const rid = await createRecord({ templateId: tplId, fields: allFields });
      const rj = await getRecord(rid);
      setRecord(rj);
      goStep(3);
      runStream(rid);
    } catch (e) { toast(e.message || '创建记录失败'); }
  };

  const runStream = (rid) => {
    setStreaming(true); setLogLines([]); setStages({}); setFields([]); setSummary('');
    const es = new EventSource(streamUrl(rid));
    esRef.current = es;
    const cur = { fields: [], summary: '' };
    let total = 0;
    let finished = false;
    es.onmessage = (ev) => {
      let d; try { d = JSON.parse(ev.data); } catch { return; }
      if (d.type === 'start') { total = d.total || 0; setLogLines((L) => [...L, { k: 'SYSTEM', v: `流水线就绪 · 共 ${d.total} 项字段`, sys: true }]); }
      if (d.type === 'stage') setStages((s) => ({ ...s, [d.stage]: { state: d.state, text: d.text } }));
      if (d.type === 'field') {
        cur.fields[d.index] = d; setFields([...cur.fields]);
        const pct = (d.idx && d.total) ? `（${Math.round(d.idx / d.total * 100)}%）` : '';
        pushLog(d.label + (d.idx && d.total ? ` ${d.idx}/${d.total}` : ''),
          d.role === 'review' ? '线下填写签署' : d.src === 'need' ? (d.val ? '按手动确认填写' + pct : '待手动确认') : d.val ? `已带出：${d.val}${pct}` : '待填');
      }
      if (d.type === 'nstart') pushLog(d.label, 'AI 正在起草…');
      if (d.type === 'delta' && d.index !== undefined) {
        const f = cur.fields[d.index];
        if (f && f.key === SUMMARY_KEY) { cur.summary += d.chunk; setSummary(cur.summary); }
        else if (f) { f.val = (f.val || '') + d.chunk; setFields([...cur.fields]); }
      }
      if (d.type === 'nend' && d.index !== undefined) { const f = cur.fields[d.index]; if (f) { f.val = d.val; setFields([...cur.fields]); } }
      if (d.type === 'done') {
        finished = true; es.close(); setStreaming(false);
        getRecord(rid).then((rec) => { setRecord(rec); setFields(rec.fields || []); setSummary((rec.fields || []).find((f) => f.key === SUMMARY_KEY)?.val || ''); goStep(4); }).catch(() => goStep(4));
      }
      if (d.type === 'error') { finished = true; es.close(); setStreaming(false); toast(d.message || '流水线异常'); }
      if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    };
    es.onerror = () => {
      es.close(); setStreaming(false);
      if (finished) return;
      toast('AI 连接中断，锡锡仍在后台生成，稍后将自动恢复…');
      // 后端不依赖连接存活会跑完落库：轮询记录，总结生成后自动进入步骤4
      let n = 0;
      const poll = setInterval(async () => {
        n += 1;
        try {
          const rec = await getRecord(rid);
          const sum = (rec.fields || []).find((f) => f.key === SUMMARY_KEY)?.val || '';
          const rfs = rec.fields || [];
          const needFill = rfs.filter((f) => f && f.src !== 'material' && f.role !== 'review' && !String(f.key || '').startsWith('_') && f.key !== SUMMARY_KEY);
          const fieldsReady = needFill.length > 0 && needFill.every((f) => String(f.val || '').trim() !== '');
          const ready = hasSummary ? !!sum : (fieldsReady && rec.status === 'done');
          if (ready) {
            clearInterval(poll);
            setRecord(rec); setFields(rfs); setSummary(sum); goStep(4);
            toast(hasSummary ? 'AI 填报已完成，请核对' : '智能填报已完成，请核对');
          } else if (n >= 20) {
            clearInterval(poll);
            toast('后台生成时间较长，请稍后从「我的填报记录 · 继续填报」查看');
          }
        } catch { /* 记录暂时不可读，继续轮询 */ }
      }, 15000);
    };
  };

  const pushLog = (k, v, amb) => {
    const d = new Date();
    const ts = [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => `0${x}`.slice(-2)).join(':');
    setLogLines((L) => [...L, { k, v, amb, ts }]);
  };

  /** 统一落库：字段核对（基本信息/手动项）+ 本人总结一并保存；status 显式传入（完成语义） */
  const saveAll = async (silent, status) => {
    if (!record) return false;
    const fs = fields.map((f) => (f.key === SUMMARY_KEY ? { ...f, val: summary, edited: true } : f));
    try {
      await updateRecord(record.id, status ? { fields: fs, status } : { fields: fs });
      if (!silent) toast('已保存');
      return true;
    } catch (e) { toast(e.message || '保存失败'); return false; }
  };
  const saveSummary = () => saveAll(false);
  /** 离开 / 导出前静默落库；点「完成」= 显式置 done（列表即时显示已完成，再次进入可完整恢复） */
  const finish = async () => { await saveAll(true, 'done'); onExit(); };
  const leaveStep4 = async () => { await saveAll(true); goStep(2); };
  const exportWord = async () => { if (await saveAll(true)) doExport(); };
  /** 导出 PDF：走浏览器打印（打印对话框选「存储为 PDF」）——所见即预览版式，无需服务端转换 */
  const exportPdf = async () => {
    if (!(await saveAll(true))) return;
    toast('已打开打印面板：目标选择「存储为 PDF」即可保存');
    setTimeout(() => { try { window.print(); } catch (e) { /* noop */ } }, 400);
  };
  const [expMenu, setExpMenu] = useState(false);
  const pickExport = (fn) => { setExpMenu(false); fn(); };
  /* 字段核对修改后自动保存（防抖 900ms）：不再需要不显眼的手动「保存」按钮 */
  useEffect(() => { editSigRef.current = null; setSaveState(''); }, [record && record.id]);
  useEffect(() => {
    if (step !== 4 || !record || streaming) return undefined;
    const sig = JSON.stringify(fields.map((f) => [f && f.label, f && f.val])) + '|' + summary;
    if (editSigRef.current === null) { editSigRef.current = sig; return undefined; }
    if (editSigRef.current === sig) return undefined;
    editSigRef.current = sig;
    setSaveState('dirty');
    let alive = true;
    const t = setTimeout(async () => {
      if (!alive) return;
      setSaveState('saving');
      const ok = await saveAll(true);
      if (!alive) return;
      setSaveState(ok ? 'saved' : '');
    }, 900);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields, summary, step, record && record.id, streaming]);
  /** 自定义模板步骤 2：AI 可协助起草栏位——用户先写要点/初稿，AI 润色成规范表述；留空则由 AI 起草 */
  const polishDraft = async (f) => {
    if (!requireLoginAi()) return;
    const k = fkey(f);
    if (polishing) { toast('AI 正在处理中，请稍候'); return; }
    const cur = (mats[k] || '').trim();
    const filled = {};
    (tpl?.fields || []).forEach((x) => {
      if (x.label === f.label) return;
      if (x.src === 'ai') {
        const v = (mats[fkey(x)] || '').trim();
        if (v) filled[x.label] = v;
      } else if (x.src === 'need' && !isReviewField(x)) {
        const v = (need[x.label] || '').trim();
        if (v) filled[x.label] = v;
      }
    });
    setPolishing(k);
    try {
      const r = await polishFieldText(f.label, cur, tplId, filled);
      const text = (r && r.text) || '';
      if (!text) { toast('AI 未返回内容，请稍后重试'); return; }
      setMats((m) => ({ ...m, [k]: text }));
      toast(cur ? 'AI润色完成 · 请核对' : 'AI 已起草，请核对修改');
    } catch (e) {
      toast(e.message || 'AI 润色失败');
    } finally { setPolishing(''); }
  };
  /** 自定义模板 AI 栏位润色：按字段索引走单字段重起草，流式回写到该栏 */
  const polishField = (f) => {
    if (!record || streaming) return;
    const idx = fields.findIndex((x) => x.label === f.label);
    if (idx < 0) return;
    setPolishing(f.label);
    setStreaming(true);
    const es = new EventSource(regenUrl(record.id, idx));
    esRef.current = es;
    let acc = '';
    es.onmessage = (ev) => {
      let d; try { d = JSON.parse(ev.data); } catch { return; }
      if (d.type === 'delta') {
        acc += d.chunk;
        setFields((prev) => prev.map((x, k) => (k === idx ? { ...x, val: acc } : x)));
      }
      if (d.type === 'done') {
        es.close(); setStreaming(false); setPolishing('');
        const fs = fields.map((x, k) => (k === idx ? { ...x, val: acc } : x));
        setFields(fs); updateRecord(record.id, { fields: fs }).catch(() => {});
        toast('AI润色完成 · 请核对');
      }
      if (d.type === 'error') { es.close(); setStreaming(false); setPolishing(''); toast(d.message || '润色失败'); }
    };
    es.onerror = () => { es.close(); setStreaming(false); setPolishing(''); toast('AI 润色连接中断，请稍后重试'); };
  };
  const polish = () => {
    if (!record || streaming) return;
    // 保存当前内容后单字段重新起草（AI润色语义：按现有内容+素材重写）
    const idx = fields.findIndex((f) => f.key === SUMMARY_KEY);
    if (idx < 0) return;
    const es = new EventSource(regenUrl(record.id, idx));
    esRef.current = es;
    setStreaming(true);
    let acc = '';
    es.onmessage = (ev) => {
      let d; try { d = JSON.parse(ev.data); } catch { return; }
      if (d.type === 'delta') { acc += d.chunk; setSummary(acc); }
      if (d.type === 'done') {
        es.close(); setStreaming(false);
        const fs = fields.map((f) => (f.key === SUMMARY_KEY ? { ...f, val: acc } : f));
        setFields(fs); updateRecord(record.id, { fields: fs }).catch(() => {});
        toast('AI润色完成 · 请核对');
      }
      if (d.type === 'error') { es.close(); setStreaming(false); toast(d.message || '润色失败'); }
    };
    es.onerror = () => { es.close(); setStreaming(false); toast('AI 润色连接中断，请稍后重试'); };
  };
  const doExport = () => {
    if (!record) return;
    setExporting(true);
    const token = localStorage.getItem('user_token') || '';
    fetch(`${apiBase}/form/records/${record.id}/export?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.msg || '导出失败'); }
        const blob = await r.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `${record.name || tpl?.name || '智能填报'}.docx`;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        toast(hasSummary ? '已导出 Word · 意见与签章区留白线下签署' : '已导出 Word · 承诺与审批签章区留白线下签署');
        if (fieldsRef.current) fieldsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
      .catch((e) => toast(e.message))
      .finally(() => setExporting(false));
  };

  const stepper = (
    <div className="v2t-stepper">
      {[['选择模板', '确定填报表格'], ['确认信息 · 填素材', '登录自动带出 + 工作要点'], ['AI 智能填报', '直填字段 · 起草总结'], ['预览 · 导出', '核对编辑 · 下载文件']].map((s, i) => (
        <React.Fragment key={s[0]}>
          {i > 0 && <div className={`v2t-st-line${step > i ? ' done' : ''}`} />}
          <div className={`v2t-st${step === i + 1 ? ' live' : step > i + 1 ? ' done' : ''}`}>
            <div className="dot">{i + 1}</div>
            <div><div className="s-lb">{s[0]}</div><div className="s-sub">{s[1]}</div></div>
          </div>
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <div className="v2-body v2t-body">
      <a className="v2t-back" onClick={() => (step === 4 ? finish() : onExit())} role="button" tabIndex={0}>
        <Icon name="back" size={14} />返回教师工作台
      </a>
      <div className="v2t-wiz-title">智能填报<span className="chip-tpl">{tpl?.name || '智能填报'}</span></div>
      {stepper}

      {/* 步骤 1：选模板 */}
      {step === 1 && (
        <div>
          {!templates ? <XixiLoading text="AI加载数据中" /> : (
            <div className="v2t-tpl-grid">
              {templates.filter((t) => t.source !== 'custom').slice().sort((a, b) => (b.hasFile ? 1 : 0) - (a.hasFile ? 1 : 0)).map((t) => {
                const selectable = !!t.hasFile;
                return (
                <div key={t.id} className={`v2t-tpl-card${tplId === t.id ? ' sel' : ''}${selectable ? '' : ' dim'}`}
                  onClick={() => { if (selectable) selectTpl(t.id); }} role="button" tabIndex={0}>
                  <div className="t-check">{tplId === t.id && <Icon name="check" size={11} />}</div>
                  <div className="t-ic"><Icon name="doclog" size={19} /></div>
                  <div className="t-name">{t.name}</div>
                  <div className="t-desc">{t.description}</div>
                  <div className="t-meta">
                    {t.hasFile && <span className="v2t-tag green">可导出 Word</span>}
                    {t.source === 'preset' && t.hasFile && <span className="v2t-tag blue">实模板</span>}
                    {t.source === 'custom' && <span className="v2t-tag blue">自定义模板</span>}
                    {!selectable && <span className="v2t-tag grey">规划中</span>}
                  </div>
                </div>
                );
              })}
            </div>
          )}
          <div className="v2t-actions">
            <div className="v2t-hint"><Icon name="info" size={13} />带「可导出 Word」标记的模板已内置原版式文件，导出保持官方表格样式</div>
            <button className="v2-btn primary" onClick={() => goStep(2)}>下一步：确认信息 · 填素材<Icon name="chevR" size={13} /></button>
          </div>
        </div>
      )}

      {/* 步骤 2：确认信息 + 素材（完全由模板 OCR 字段驱动，不写死固定栏目） */}
      {step === 2 && (
        <>
          <div className={`v2t-s2-grid${(matFields.length === 0 && aiFields.length === 0) ? ' single' : ''}`}>
            <div>
              <div className="v2t-card">
                <div className="lbl req">填报教师</div>
                <div className="v2t-self-card">
                  <div className="sf-ava">{(user?.nickname || user?.username || '师').slice(0, 1)}</div>
                  <div className="sf-body">
                    <div className="sf-nm">{user?.nickname || user?.username}<span className="v2t-tag blue" style={{ marginLeft: 8 }}>登录身份</span></div>
                    <div className="sf-sub">工号 {user?.username} · 统一身份认证自动带出</div>
                  </div>
                  <span className="v2t-tag green">仅可为本人填报</span>
                </div>
                <div className="v2t-tp-grid">
                  {dbFields.map((f) => (
                    <div className="tp-item" key={f.label}>
                      <div className="l"><span>{f.label}</span><span className="mini-tag db">自动</span></div>
                      <div className="v">{f.editable ? '填报时自动带出，核对页可修改' : 'AI 填报时自动带出'}</div>
                    </div>
                  ))}
                </div>
              </div>
              {manualFields.length > 0 && (
              <div className="v2t-card" style={{ marginTop: 16 }}>
                <div className="lbl">需手动确认</div>
                <div className="v2t-manual-grid">
                  {manualFields.map((f) => {
                    const opts = fieldOptions(f);
                    const val = need[f.label] || (opts ? opts[0] : '');
                    const isRadio = f.input === 'radio' && opts;
                    const wideCls = (isWideField(f) || f.input === 'radio' || f.input === 'daterange' || (f.input === 'select' && opts)) ? 'wide' : '';
                    return (
                      <div key={f.label} className={wideCls}>
                        <div style={{ fontSize: 11, color: 'var(--p-t4)', marginBottom: 4 }}>{f.label}{f.req && <span style={{ color: 'var(--p-danger)' }}> *</span>}</div>
                        {isRadio ? (
                          <div className="v2t-radio-list">
                            {opts.map((o) => (
                              <label key={o} className={`v2t-radio-opt${val === o ? ' on' : ''}`}>
                                <input type="radio" name={`need-${f.label}`} checked={val === o} onChange={() => setNeed({ ...need, [f.label]: o })} />
                                <span>{o}</span>
                              </label>
                            ))}
                          </div>
                        ) : f.input === 'daterange' ? (
                          <DateRangeInput value={need[f.label] || ''} onChange={(v) => setNeed({ ...need, [f.label]: v })} />
                        ) : opts ? (
                          <select className="v2t-inp" value={val} onChange={(e) => setNeed({ ...need, [f.label]: e.target.value })}>
                            {opts.map((o) => <option key={o}>{o}</option>)}
                          </select>
                        ) : isWideField(f) ? (
                          <textarea className="v2t-inp-ta" style={{ minHeight: 64 }} value={need[f.label] || ''} placeholder={f.hint || '请填写'} onChange={(e) => setNeed({ ...need, [f.label]: e.target.value })} />
                        ) : (
                          <input className="v2t-inp" type={f.input === 'number' ? 'number' : 'text'} min={f.input === 'number' ? 0 : undefined} step={f.input === 'number' ? '0.01' : undefined}
                            value={need[f.label] || ''} placeholder={f.hint || '请填写'} onChange={(e) => setNeed({ ...need, [f.label]: e.target.value })} />
                        )}
                      </div>
                    );
                  })}
                </div>
                <div style={{ fontSize: 11, color: 'var(--p-t4)', marginTop: 9 }}>以上为需手动补充的栏位，请按实际情况填写</div>
              </div>
              )}
              {reviewFields.length > 0 && (
                <div className="v2t-card" style={{ marginTop: 16 }}>
                  <div className="lbl">意见与签署<span className="v2t-cnt" style={{ marginLeft: 8 }}>由相关单位 / 负责人填写</span></div>
                  <div className="v2t-tp-grid">
                    {reviewFields.map((f) => (
                      <div className="tp-item" key={f.label}>
                        <div className="l"><span>{f.label}</span><span className="mini-tag mn">线下</span></div>
                        <div className="v">系统不生成、不代填，导出后由相关单位填写签署</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {(matFields.length > 0 || aiFields.length > 0) && (
              <div>
                {matFields.length > 0 && (
                  <>
                    <div className="v2t-card">
                      <div className="v2t-sec-t" style={{ marginBottom: 4 }}>本人总结素材<span className="v2t-cnt">供 AI 起草「本 人 总 结」使用</span></div>
                      <div style={{ fontSize: 12, color: 'var(--p-t3)', marginBottom: 13 }}>按"德、能、勤、绩、廉"框架分节提供要点，点击节标题展开填写；AI 仅使用您填写的内容与校内数据，不编造内容。</div>
                      <div className="v2t-mat-grid">
                        {matFields.map((f) => {
                          const st = matStat(f);
                          const required = (f.hint || '').includes('必填');
                          return (
                            <div key={f.key} className={`v2t-mat${required ? ' req-mat open' : ' ' + (mats[f.key] ? ' open' : '')}`} id={`wrap-${f.key}`}>
                              <div className="m-head" onClick={(e) => e.currentTarget.parentElement.classList.toggle('open')} role="button" tabIndex={0}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.parentElement.classList.toggle('open'); } }}>
                                <div className="m-badge">{f.label.slice(0, 1)}</div>
                                <div className="m-tt"><div className="m-t">{f.label}{required && <span style={{ color: 'var(--p-danger)' }}> *</span>}</div><div className="m-hint">{f.hint}</div>
                                  {memPrefill[f.key] && (
                                    <span className="v2-mem-tag" title="来自你上次的填写 · 点击清除" onClick={(e) => { e.stopPropagation(); setMats((m) => ({ ...m, [f.key]: '' })); setMemPrefill((p) => ({ ...p, [f.key]: false })); }}>
                                      <Icon name="book" size={11} />记忆 · 清除
                                    </span>
                                  )}
                                </div>
                                <span className="m-state" style={st.cls === 'filled' ? { color: '#0B7A4B', background: '#E2F5EC' } : st.cls === 'empty' ? { color: '#B45309', background: '#FEF3C7' } : { color: 'var(--p-t3)', background: 'var(--p-fill)' }}>{st.t}</span>
                                {required && (
                                  <button type="button" className="v2t-ai-fill-btn" disabled={aiBusy === f.key}
                                    onClick={(e) => { e.stopPropagation(); doAiMaterial(f); }}
                                    title="AI 结合校内数据生成该栏目要点">
                                    {aiBusy === f.key ? '起草中…' : '✦ AI填写'}
                                  </button>
                                )}
                                <span className="m-arr"><Icon name="chevD" size={15} /></span>
                              </div>
                              <div className="m-body">
                                <textarea className="v2t-inp-ta" value={mats[f.key] || ''} placeholder="每行一条要点"
                                  onChange={(e) => setMats({ ...mats, [f.key]: e.target.value })} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <WarnBar>AI 起草的总结仅基于以上素材与校内数据，未提供的部分将以通用表述带过；生成后请逐句核对再导出。个人信息仅用于本次填报，不做留存共享。</WarnBar>
                  </>
                )}
                {matFields.length === 0 && aiFields.length > 0 && (
                  <>
                    <div className="v2t-card">
                      <div className="v2t-sec-t" style={{ marginBottom: 4 }}>AI 可协助起草<span className="v2t-cnt">按 OCR 识别出的叙述栏位</span></div>
                      <div style={{ fontSize: 12, color: 'var(--p-t3)', marginBottom: 13 }}>以下栏位可留空由 AI 结合校内数据与表单已填内容起草；也可先写要点或初稿，AI 会在此基础上润色。生成后请核对修改。</div>
                      <div className="v2t-mat-grid">
                        {aiFields.map((f) => {
                          const k = fkey(f); const val = mats[k] || '';
                          return (
                            <div key={f.label} className="v2t-mat open" id={`wrap-${k}`}>
                              <div className="m-head" onClick={(e) => e.currentTarget.parentElement.classList.toggle('open')} role="button" tabIndex={0}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.parentElement.classList.toggle('open'); } }}>
                                <div className="m-badge">{(f.label || 'A').slice(0, 1)}</div>
                                <div className="m-tt"><div className="m-t">{f.label}</div><div className="m-hint">{f.hint || '可留空由 AI 起草'}</div></div>
                                <span className="m-state" style={val ? { color: '#0B7A4B', background: '#E2F5EC' } : { color: 'var(--p-t3)', background: 'var(--p-fill)' }}>{val ? `已写 ${val.length} 字` : '可选'}</span>
                                <button type="button" className="v2t-ai-fill-btn" disabled={!!polishing}
                                  onClick={(e) => { e.stopPropagation(); polishDraft(f); }}
                                  title="可先自己写要点或初稿，再点 AI润色成规范表述（保留全部要点、不编造）；留空则由 AI 起草">
                                  {polishing === k ? '润色中…' : 'AI润色'}
                                </button>
                                <span className="m-arr"><Icon name="chevD" size={15} /></span>
                              </div>
                              <div className="m-body">
                                <textarea className="v2t-inp-ta" value={val} placeholder="可先写要点或初稿，再点 AI润色；也可留空由 AI 起草"
                                  onChange={(e) => setMats({ ...mats, [k]: e.target.value })} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <WarnBar>AI 起草内容仅依据校内数据与您填写的要点，不编造事实；生成后可逐栏润色并核对。个人信息仅用于本次填报，不做留存共享。</WarnBar>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="v2t-actions" style={{ marginTop: 14 }}>
            <button className="v2-btn ghost" onClick={() => goStep(1)}><Icon name="back" size={13} />上一步</button>
            <button className="v2-btn primary" onClick={startFill}>{aiFields.length > 0 ? '开始 AI 填报' : '开始填报'}<Icon name="spark" size={13} /></button>
          </div>
        </>
      )}

      {/* 步骤 3：AI 填报流水线 */}
      {step === 3 && (
        <div className="v2t-s2-grid">
          <div className="v2t-card">
            <div className="lbl" style={{ marginBottom: 11 }}>填报进度</div>
            {['parse', 'fetch', 'generate'].map((k, i) => {
              const st = stages[k];
              const names = { parse: '解析模板 · 识别字段与分组', fetch: `读取教职工信息（${user?.username || ''}）`, generate: aiFields.length > 0 ? '直填字段 · AI 起草内容' : '直填字段 · 整理表单' };
              return (
                <div key={k} className={`v2t-stg${st ? (st.state === 'done' ? ' done' : ' live') : ''}`}>
                  <div className="s-dot">{st?.state === 'done' ? <Icon name="check" size={12} /> : i + 1}</div>
                  <div className="s-tx">{names[k]}</div>
                  <div className="s-st">{st ? (st.state === 'done' ? '完成' : <span><span className="spin" />进行中</span>) : '等待'}</div>
                </div>
              );
            })}
            <div className="v2t-fieldlog" ref={logRef}>
              {logLines.map((l, i) => (
                <div key={i} className={`lg${l.sys ? ' sys' : ''}`}><span className="t">{l.ts}</span><span className="k">{l.k}</span><span className={`v${l.amb ? ' amb' : ''}`}>{l.v}</span></div>
              ))}
            </div>
          </div>
          <div className="v2t-card">
            <div className="pc-t" style={{ marginBottom: 12 }}>
              <span className="v2t-tag ai">{aiFields.length > 0 ? 'AI数据填报生成' : '智能整理填充'}</span>
              <span className="pc-hint">
                {aiFields.length > 0
                  ? (streaming ? (hasSummary ? '本人总结正在起草' : 'AI 内容正在起草') : 'AI 内容正在生成 · 请稍候')
                  : (streaming ? '正在带出字段…' : '正在整理表单…')}
                {streaming && <span className="caret" />}
              </span>
            </div>
            <PreviewDoc tpl={tpl} fields={fields} summary={summary} khnf={khnf} streaming={streaming} />
            <div className="v2t-doc-note">{isCustom ? '表单预览 · 按 OCR 识别栏目顺序展示，可进入下一步逐项核对修改' : isKhDoc ? '纸面预览即导出效果 · 意见与签章区保持空白，线下手写签署' : '纸面预览即导出效果 · 承诺与审批签章区保持空白，线下手写签署'}</div>
          </div>
        </div>
      )}

      {/* 步骤 4：预览编辑 + 导出 */}
      {step === 4 && (
        <div className="v2t-s2-grid">
          <div>
            <div className="v2t-card" ref={fieldsRef}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 }}>
                <span className="v2t-sec-t" style={{ margin: 0 }}>字段核对</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="v2t-tag blue">{dbFields.length} 项自动带出{aiFields.length > 0 ? ` · ${aiFields.length} 项 AI 起草` : ''}{manualFields.length > 0 ? ` · ${manualFields.length} 项手动确认` : ''}{reviewFields.length > 0 ? ` · ${reviewFields.length} 项线下签署` : ''}</span>
                  <span className={`v2t-autosave${saveState === 'saved' ? ' on' : ''}`}>
                    {saveState === 'saving' ? '保存中…' : saveState === 'saved' ? '已自动保存' : saveState === 'dirty' ? '修改待保存…' : ''}
                  </span>
                </span>
              </div>
              <div className="v2t-pv-fields">
                {fields.filter((f) => f && f.g !== 'gm' && f.g !== 'g0' && f.label !== '考核年度'
                  && !String(f.key || '').startsWith('_') && f.src !== 'material'
                  && (isCustom || f.key !== SUMMARY_KEY)).map((f) => {
                  const wide = isWideField(f) || f.src === 'ai' || f.input === 'daterange';
                  const isAi = f.src === 'ai';
                  const isRev = isReviewField(f);
                  const opts = fieldOptions(f);
                  const ro = isRev || (f.src === 'db' && !!f.val && !f.editable);
                  return (
                    <div className={`pv-f${wide ? ' wide' : ''}`} key={f.label}>
                      <div className="l">
                        <span>{f.label}</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          {isAi && (
                            <button type="button" className="v2t-regen-btn" onClick={() => polishField(f)} disabled={streaming}
                              title="AI 结合数仓与表单已填内容润色该栏目">
                              <img className="rg-xixi" src="data:image/png;base64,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" alt="锡锡" />
                              {polishing === f.label ? '润色中…' : 'AI润色'}
                            </button>
                          )}
                          <span className={`mini-tag ${f.src === 'db' ? 'db' : isAi ? 'ai' : 'mn'}`}>{f.src === 'db' ? '自动' : isAi ? 'AI 起草' : isRev ? '线下签署' : '手动'}</span>
                        </span>
                      </div>
                      {isRev ? (
                        <textarea className="v2t-inp-ta" style={{ minHeight: 56 }} value={f.val || ''} readOnly
                          placeholder="由相关单位 / 负责人填写并签署，系统不生成" />
                      ) : f.input === 'daterange' ? (
                        <DateRangeInput value={f.val || ''} onChange={(v) => setFields(fields.map((x) => (x.label === f.label ? { ...x, val: v, edited: true } : x)))} />
                      ) : opts ? (
                        <select className="v2t-inp" value={f.val || opts[0]}
                          onChange={(e) => setFields(fields.map((x) => (x.label === f.label ? { ...x, val: e.target.value, edited: true } : x)))}>
                          {opts.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      ) : wide ? (
                        <textarea className="v2t-inp-ta" style={{ minHeight: wide && isAi ? 84 : 56 }} value={f.val || ''} readOnly={ro}
                          placeholder={isAi ? '可点击右上角「AI润色」重新生成，或直接修改' : ''}
                          onChange={(e) => setFields(fields.map((x) => (x.label === f.label ? { ...x, val: e.target.value, edited: true } : x)))} />
                      ) : (
                        <input className="v2t-inp" type={f.input === 'number' ? 'number' : 'text'} min={f.input === 'number' ? 0 : undefined} step={f.input === 'number' ? '0.01' : undefined} value={f.val || ''} readOnly={ro}
                          onChange={(e) => setFields(fields.map((x) => (x.label === f.label ? { ...x, val: e.target.value, edited: true } : x)))} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            {hasSummary && (
            <div className="v2t-card" style={{ marginTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 11 }}>
                <span className="v2t-sec-t" style={{ margin: 0 }}>本人总结<span className="v2t-cnt">{summary.length} 字</span></span>
                <button className="v2t-regen-btn" onClick={polish} disabled={streaming}>
                  <img className="rg-xixi" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAqJklEQVR42u29eZxdV3Xn+11773POnerWoCpVabZlI9mWjY0tYwcbLIMhDAGaoRRIOnnkJa95SRp4aTok/ZruUnXyMnS/NCHNGF6nE0ggSEwhBNINbdmAMR5kecDYlgdZkjWXarzTGfZe749zywMhn/7AB9mWnfP53I/qc27p1rl77TX91m+tLZyB187JnXbsgntl25YtyvbJIIjyT9fpv1RVROQf3p+aMmfqd5Iz8aGzT91w+ezMiUvHnTvMv3zT10Uk7QvnjNMEd6bsfICZ//o3q3Ro6L/d8j93v+rEd28lsZaVu//HPfMf/utfFpHbppgy00yHfxLAT/ragci0hK9/4JMfWrO49KpHvvZlv2dulu8YYd3JExdd1hz8yrGbv/HCiZ+67sSZpgnuDLH74ZYPTU3s2f2lV86c7Phqsy61Wt0MO+iKz04e27Pyti8vvBn46I5t2xxQnCkCME/fQiKqP7qz3LFjhwBkre6K2eMPVW87uMfeoYelm5xkfWOejQMLZoVbCHneXfvjP9uUmXqGHPnTpgEiKEz/yKZhx/S0TgMXXXjWkW99wy4cT8xgLwSxvidRr6CND8ON2FGEfT/+sz1zfsM8XZHWvn2fat5+wx9d9GP8Z52cnLRDP/Prc2vWb/z06Dlb7Xyy3pyyqznYbYYeq+L68LoDb3rJ1V8CZMcNN/gf1bk/ePufXXrnN//Lpiffe84IYPfuKQtgj+z9lUpv/98vf0H9EULgnbt2hSnUXPsrH3jf+hds/S9rV4wt+YXFMChGXnj+xd+57OVve4tsf+fC1NTUj+iA+4+w+L2/dO2HpgFu2LHNPqeSp927r3EAx775mx+a/fa/1tmbPrThx0yeZHJy0gJ85A8+eOXv/cZ79RP//v3vdZHjx9m5quXq69FP1g9f/67ZY9/8d99XVfOjbo5nvQZsu2FbAEhq9bOGaxVN2veNAeza8n35X5kHVbW7d+92u3fvdqDs2rXLA6x/6RvNugsupnHuefPe+74dF3bv3u1U1aqq+V8KZMdU+f7MzSNJFNVdyMcXvv1vBpel85wQgILI9HRQnTKkS2fhZyWKFyOAyX9k0fuLKCKiIuKvvfba4tprry1AdO8DMy/+2k0HvrD/wYe/umffol5/8+EPv/s3P3Lzf/zjT78JQa+99tpCRLyIBBHRqSk1fYHID8kt+no1k0gxY2PTqQwOZY1+6CXPjShI+2b25v+ehOz8Gi4nirLoH9nxVkT8cgyvrdaq46eKC2cXe1uCmhekeXHZkf2Ht7bbLdubOcCKumeFIzGydGU99V/4yl9/+RuDA4O31mK5b6zZeGDd5nMekUE5NT3d//ydO61s3/4PHXSRVCSftSpZTG1z9XHhTD+XwtB4XSy9mQQfgW26HxKJiIj4fftmmmuG62+fS+3P3nvYX6JxfdiODqIOvIfmxAj1XuqHzjrfZC0V0ZwQ+5A6kR7xdb28uI7eEo+caLHn6P0ndn/11tvOGV/xhXUbNn5ORmVRp6YMO3boUxy11GIjJzDadph67bmZB5hGbJmLkAjCQLx8e2pKjYgEQFsnFv73wtT+7ZJxG5diMAMRISYUEIoCJCBRLzEaEhsnYA1UAqwBMxfDEYdPM7TnxqUXZdaabGVazL2ue3zmdXPzt/3W0bvv/Xfywi07mZ5+agBQWPFqaDgLgdHy5vefIyZo2QZVRyMzfzgiCEUYKE3QxuvM9HbJ9fDh2rF29LE2zV9Y8JCp9wMrhAxM2hGTdzFFBto3TpKBaCmAAjgWlCwFl2HFC1EA5x2tDrpkx8JiXKPbObKpsdT77OHb976uXaTvkiuvXLz99R+PgNDxkcm8wZoCFh8ts+kbTjxXBLBDAEV0VI1p5JmhK0mJ01x2xD98++2DB+a6X6xMrL72REExNhhMXLE2A4qWki6AzwQNpQkiKEYEBLwo3ggtKd+XAIbSstQiJUaltbho22nGbGVtuOvkYf2p1f4Xqyrnfv+WW95wwdYrTgF0fWTSwhF8hslbo8+tTHhXqcpFdnBl7ILrpIZWGryqyp49r7epRJ8e23jOtZUm+eZxdeMVY4aBqFDSDphCsAomKKJKaazKh7b9V4QSixILJCIkRkiMoRo5VgwPMN6MadIzlYHV9nhb82pSfUnD65f27ftuE5A0rcXdDIJX8DLy3BJAP9YU3x52JpAW0E2DFRGVVuf3zjrv/NfWquSDkUZRP/cJQC8tzY3R8oYoREFwKrgALkCEkCgkCAlCDCSiVEygYgNVF6iKMlRPWDUcMxiDqw5HM+2lvFavXB2fyj8JaJZntpMK3gsYrT63nHDfllrVJsaQe8f8wlL6rf/+rctWbzznX1drkYfgAubxnVAAoQDbNzsugAYpNQDlKSmSCaCKCv13FA3lz6oFuAJCjiEnsg4nliJPomPznWK0WXvjY7fe+rOPHfqT+723eBVwEj83oyCVKghpoaTYlUMrRn97Yt0qAuAx8uSHyAuQQnBey8UNoKoIHiMBRRH6rqUPGqhqX11ARVGjaChAPJaAoLjIgAfEkvvEzC0VIU0X/7CQF73/5NzuQlYZh41LDdi2Up9TAvAqVWsciwvz4cDiht/86Y1nXaSq5GCdyFOAl+AV8UKMUNMCIwGxAWc8YhSRgJH+4msJQagCoXTGuYIPSvAQPKgKKg4jgkRVLEO0lxaNLwIq1Q0PHsj+3/mj857zBx0+X1nGDrueWwIogjprhKXFhTC6ZtOlI8MVvHqsWOwPBq1eaPiCWtTGNbqgHfAZ3mdo8ARfEIKHAEFABIwx2MgixmJsjBgLJkGLmKwX4XNDjiNTQ2V0PTY6xfzMYwzVBrTZGB9/rG1Clgeq3c5qEGRag5YfrWe0APYMbBb0BpG9P7ve9xaRZCWXXvP6UDp/+Qd/PPSUensJcUdZmj/MkX1HmT/VgtxicFgEawxGBREpoyERpC8IpDRF4pRqM2Z4fJjq0EqkPoLPGywuBrJeTnVwjCxtQb4g55+zSY8cOIuF9mEGB3z9gx/842R29t05O0SfDkz0tAlg5061W7dKDn+Ku+P1l4b2UVa+4B1mxdgKgwasmB9Y/IDtHKE1dx+P3HeQ1qkCi2OoNsBQrUIlMlhrECMYAUEw9BcfUA0o4H0gzT35qZz23EmKxkkqY0PE4+tp1EZZahmCd9SaY3ROtVg53JQXnHsphd8PjXz43e9+IBKRFHY7uLY4I3lBqiXE8J8/N78xdYMfvqr+5euOP3Sf3XLNz8v5568hBDDmiT8dOgHTPcCRB27i3juOsnpwmLVjQwwO1MA5CAEK39/m+qRH1yfQ+74zlsiCs+X9NEU7Kd1ulzQKDJ+/Bc9q2u0KRVKjfeIAgw3lyPGjfP6rX9TxEccd+Zuvn1hRn55699ZvTU2pmZ6WcGYJYEoN0xI+8LnFl+X16ifXT7gNt96Mzs4j078cWL/SoH0DCxBSxbQP8tDtX+Ombx7gks3nsHFlk+A9J+cXKFQZHRlidHQYiuIJrF5+SDYTRczOznP81BwisGp0kMFaFbKCk8dOMhcyzr3qZaisoD0v5HlGZDPyIuMd/+le7niwres2bpTNm8/O1g7Mvef3fuvyj51umov7SZud7dvFf/q73ZcfXXB/Pz7iooYpipkT4px0qEUJ8ESoHQow3ZMcuvsbfOFv7+KS8y5gzfAAraU2N959L63cEwwsddqsWTHMW6+7GvtDdo2qEiLLV755Mw8deIyhZhNrHbERtl16PqtGmoyNDXHsoYPsueGbXP6a19EYjAldgw8RkTOcu3aQR0+ohO6iP3ysGyXVjR/9nY8faYvIp5a/17NeAGNj5dpMDFeuHB4jiiTkd90l0YljLdaMpzQbtcfjHUWQTo/u4bv4zOe/y/DQBBtGB6hFhqja4G2vehnUq2AM+IyZkycRXyA26muBlgAQgohB8pyrLzyHN77sMkiSUsV6GUUvLX/fWl6wdhXX33U/+/buYdOLXwIqmNwgCGvHGyBLOOesZp3i8LG27XXztwOf2n7v6YuGfqJQxLZt5YM2KmFVI0ZPnTJy6FDGYmuJStIjjswyRQXNQNLjXH/9Tcx3hResHWdsoEa1EhPFEb4IpHNtioUWoZcxOjKCtfYflgtlOZ0zrBgeJvQCxVwbP7dEyAtcHCHWoc5RqVZ4waqV7L31Hnrzi5h6hDqDODh7vEoURxhjiJJEHEivlw8bAU6jH/iJCmDXrvLfR46EFQ8+ihw6jLTbnqCBiRUxIIRQ7n6TejqH93Pb9w6wZnyU8aEBBioxqtDqQK8XUGMpNCLvQLFUoLmiXtFQZsgEC8GiXtBcac/lpO0MDYK1EabI0SIv5WQcWMO6lUNInnLf9x+EOEJdGcNuHK8wNNigUqvTrBqpRQX1yK789k19fOg00VV+oiaov/4cPmpMHmB+NmBsTHOoztnrnqhEagApUh555FE63ZxVQ02qUUxeQLsoEIGDufCNPfsYHlzBtvM2MFHM4mxUJmtSemGVZeZQIOsFlIKHesLeB04RfMHLL9rA2mip3GYmAoFK4lgz1GDfAw/zohdfjrEWQmDNCsPZa1ew2IsYS9rifZvYxGN7739oFDikpylk/MnmAX0JHH6o3cuKOktLC0SJMFjpMT4SPRG9FECWcuzUApF1RE7IgzKXBiItWDQJ/+Ezf8fndv45hIJ/+77/wL94xeWsytpgHBoU62y/NqAUhWBRDnSVL+w5xAf+5PdZWDjFG9/wVj7xrn/OqHT6vr/c7SsaCfcc7tBe7FJv1sBDswEbR3ocmu0yUlWsEWwU6hLsIHBoxw6eHAM/uxOxTmtBNQRI5yBtkXTnqUfnP4E3FCXq1u4VCNDLCjpZhrMOa+HRhZzd138VS+Atr38TEw1HJwgnW10GBurkPhAjJMYiKuRByNIeHW1y196bWFg4xUXnbWbjykFmWj2GawEXFJUAPmAMZEWgm+XUrSE4iJOIs4Z65L2MWqVK8AZnvVSMyBlXD5B8PtKihYQOxi/hfAtDeBJLtx/EGAdi6KU5WVYgIuReGa1FXH35VnwI/MIbXse/fOfP0V06TifPaacFrVxp91+dArJCKYIhCRmve+kVAFx16aX85//0OzScp8jzUvBB8YUn9VCIwbAMJgkSCY0kEEvAll4KQYKq95xpUEQtppPlGSq5Ws2JSNEQHuc8SQBMTLXexBiD94FuWpCmOULA5gv8/q//Ctdduple5yizD99N1GpRGxhirp1TqMFZJY6g4gyJgUZSJyzN89YrL2LFR/4js+1FFh7eQyVtY5MYTTMksgQ1dHLFVupUqw5M8Xh5TX1Bp9tDJSpRVCNGtTBnjAAmJ8tIqGJDihbkpsBogZCiadavjvXBm6jC0PA4xkV084yZVofUl0mVVWWgm/JzV15FmnXZf+chWt5x78wsS6knD+BRnHVUnaPmhGbkGK9aau0jXHvW2bjYMH//ETRYjuWGegWqIRAKZS71DA6PUh2ooOpLOyAe73PSIsN5D+IRNU9JHJ/1Arj33hsEoBp7DUVKqilOMnJS8l63rDeGvh9zEWNja6k1BkizQC/3aOhhxKAB5pZSHjm6j6BKYQw9NSRxwvBgk2a1QiUSrLUUeU6n06PTy3mwl9KMHYcXTlIRqFUSXGSoWvAYMq+EIudEx7L23NVQcWjeA/EggazI8d5jpVRTEQmShHDmoaFFWsSqJJqXpUEt6HY6kIOEPspuhLGxNawYXcXc8YMYI8SxJbGWGFMWuATEWCpJRLNWY3igRrMWUYmkNBuEMqb1gZB5up2UTienKAqMgDOCtYqLwDowVpjteJa0ygs2rAY8mIAQQD29tIBQ5i3gSQxZpep6PIXLeAYIICJziIbI5XifE7tA2lmC3IOasoolgfpgg3POfSG3HT8IoSCyVWpJxHBSoRpFRM4ROYezjkpsSWLBmRxVHi9Vlo7FY42nHkMVIRRPZNxiBXEWNYpxwtFWRnV0gnVrh9GQIrbPBPAFeZEjJiCKVhKj9djvv/yFlcMlXXRap6ef5QLYsuWkAow0U9IOJs3ygpCiRY/FuTnotiCuo2LKMMgJW86/kPvv30uWzhMNNhmsJYwPNkmsIRJwfcBfTMBIaZs1ZP0iPU9kuQgaG8RZXJASmjbLUU4/7NKce2c9l161GVMPZflTQAjk3R5zi22siXBSFGMDtTiJO/du2rQpnZyctCK7/LM+DJ2cnAyqKusnuh9IzJHdYw2N1adFCF7n5udJ23NIyCFkSPBoCIyNNrnw4qtY6KYkThkZaDBQiWhUhCQRXBJwcYGNctA24eavIn//GfQrf4X+3V+R/+2neXTnp+nNn0SqBmKFCuUrAo0hOEFqjn3H5zDD67l4ywQaCozr8yyMZ36uxUK7p84UxaphGw9Ec/esG3fvV1W54IILzgwwbhk3/+ntb9z/2pfXf2ZssPu5dWOJa1S8LM3PhrmZ456iA5qhZCAFmIzLLt7C2NmXszg/Sy2CyCliA2oKdHnXUyC1iBM9x52PtLlvxrJ/NuZbj3b48qEuMjRQclkiU2pCYiGxqBNM3dFuL3LriSqvvPYSpJqBC2ViZjxIEQ4+dlKd5HLemrqbGMyu37wmeeXL3vy6fQDT06evh8z95JvxRKempsyarW/oWGsmd334L36zin134dO13bkThPGVwQw0DaHM7FWgWjVc97KXceMNnuMnHmP4rNUEcaWTXK45lhQIRq6+ktsPtPn2wVkaVYfRCm97+ytJBhtollJyXATtsyVMYum2F/nyPSmX/9RVrNwQEUKOMctJYVC6LbM4N895a5JDE8P+z17+jrHfFbm20CfIw2feqIInV5L27/7i0C13P/KiF5419Ovnb77oLaE5HiSODEEfD01FhBOzwp133cV55hHWT1QhqgCGoH1hEbCRJV3ocdPNDzDb6/FTl21izTkThKzbj+fLEgKuJG4dnely032WCy55ERdsHSbQ62NIBSGEYEww2aMHv7/n2w//2nlbLrhzZOsrF37w+c/oWRE7d+602/uNEarqFr7zpVsG1597KbZaAI5Q7kRFECO0u1Xue/g4zD3IqmSO8UHFVfp89GVn6ixUEjC2LFPmeX/xy/UKuefwnOeRE5YO41x6yVmMnxMRJMdIAPEE9cHgNSz1xC/KFfGGq29fft7Jp3ECy9NCw1ZU9nz8T93Wd74zX/zuly6oDQ180w6PraDdK1RwSBmaBgVjHTDE8UXHwWPztE8dpOpnqLge1Sgjth4RfYKkKAZFyL3QKRzzqWMpq1GtT3DOxgnOPjuGRkagy/KG1lB4Y4JFhPyxzq/FG17x0dtv/3h02dZ/UTzdo2+e1p7Y5Tah7P6vX24S+wVbqa3VJYtqgZiyAUCNRyRC4iqYATppnVMLnoVWl06WUmQZhfcUT0pQrUDsHFEcU69HrBqPGVqhkLTRkKLBI3hCsIgXTEMIrXZXF/U9bt2rPvGPti89F8fVLH/Z2dt3rq82Bj9cCeuuwy8k0BXVDDUZWAtiwYKJHERR/14E4krTo4HHGVmifYddLEc1hBDKRE09FIpVW7qRgtxrektIw2/E5/7MHtWdVuSZWfxnbF7Q7t27Xdn5CH/xuQOfGMuP/Mqlo8fD+EhkSFy/5JWD5gQKwJfVL9OHHySAkX4K2+8WEClBZCnjf2NNX1hApoT5Inxvfya3PBr2Dvn46u3v3d7dufN78fbtF2bwPBrYNKVqpkWCAH/4RX3fgw/P/vvDD9xaG7LzbF4Z5OI1wuYxmBjIGUgKrOuHNaYoeSwUIPnjAygej6bFgYn7dWJP6pWFrvDoicCdB3rcfTDn4RkbNGrKxNjgDZeenfzie97z2sempna76elri+eFAJYXf+d35kcePTXwofl58/a5xw7TmXtUO91UOl7J0yWi9Dh1TjEY9RivzDMUzVKLI4YbFRqVCGsEZ8wT7Uoe2t2MY/NziKvxaGuC460aHZ+wqHWwCUnsqMYWi1MTD0sS6QODI/Ev/NH/ve22yUm1u3bJc9sHLC/+57+vqx7a77/UWrIvnjs050M6Y4o8kzwoYmM0pHQXZ1hcOkm33SJPWwzqI1SLQ1igXhtgqF6lXqkSO0OeF8wtLtFLl4hrDWblPE75MeqVOvV6SXMxQFHkhH6+ERQfTN262HWGG/a9f/T+l3xscnKn3bXr6fcFT4sAljmWO783P3LwYP2riwvuivmjrYLslEvTFtgarjpGkXfx2SK+M4/3LTTkaFCC91TCSRr5A2h6jDQHUcFYwVphqGooKuuZ1410QoMkLhFUYy2Co/CKhpyg+eN8UhXng1RtUqlTq8m7/ui3X/ShyZ1qd21/ejVBnp6JV/AdpXLr1/0XFhftqxeP5EXonXTet+imKXFjLdXGMEWR0WvNkHdm0LxbRjcaCMFTBCDvkfS+Ry0cwIjDijBStxzNz2aOdVQiR+wiBIuxELAkroeTglYaEYKUXTaigEXEBS8JlXrTNOvF23/3/7ror08nDfHpb9JTle27MKpw5w3FJ3o9++ql40WBX3KqPYQcX+RESQ3nIK7EJLVBoqiOjapYm2BNjLVJP86v0XHnkEqVSr1BvZ6wlFeY8xM0KjFRFCM2xjiLxzJWn+Gy8ZNcNjHPZatnqEYZxhkiZ7AWnMMkMYQi104v+vgffuzurdu3i5+aUvOcEMDUDuyu7eL//Kbi/+ll7ufnj4fC+LYT38aSk/XaBCkTKLGKWIjiCkmtSRRVS0qhicDGGFNBXIyLY8Dxjv/zf+Of/dxb6WU5zlnURKiJCMbipYJlkS2jbYZqCd96cJ51g4ZLJxYQzREBa0oT5iwmNoUaouapxequj3zyoZXT0+jTNbjptDVofPz226N3bpX8M3uLd5yYsf9m9iheisxq6GI1xUjOYp7iKsNYV7LcBMomjKSOaEB6Br8ccmpA1RFyQxxF3LXnHrK0SyW2GBQnhmAEa0rmQzPxCMLt+08RgMPznrNGDAdbnmO9hMiU9BhRRawxhLZ3ychZh0+1PgwyuWOHmr4NPPM0YOdOte/cujX/2sPZS+eW+OjCDErqjeRtMZpiyFBS8iLDukrZX6GKCWXLkbERNq4RVweI4hrOJURRjLMJzjmSxHH3LXfw4N33Uam4PsBmsTYq21GtI6glih1HlxwpEX+1d4abH+0wNqB96jogBWIUYzzOifV+qTC29tY/+Oi+X56eljC587P2jNOAPozr/8d3Htx+8Jj5k8U5Wym6IYhPjWgPoxlGUjrdJdI0oxHFZfaqIKZPfhbBOIeTGCOC9wX4HiKmLLQbpV5pIHh8UWL74izOGoxxRMbSy4Y5sdDiFReMMtfN2HrWEGsbyv65QOQs1qekRYFzEU4UMYqKmFDkmmJ+/9NfOvm1n/tnY0dONyxtTkNrkv7PG+5587nnjH92pWTjRx6Z1TxLTQhtoEA0xUkXX7QIqiU5tg8zLNdeRKRsKzWuXCDnMM6VfFAC1gQkspjI4YzijMcZwZkSqXYOKrUmDy+N4X2P88YMWyYsGMOprEpkDElsEN9GixTRAgkeq4UJRU69URsbaGTnqKrs2rXLnHEmaHTtyjc1hwYYiTrFi1cdkM7Ju2ktzWBDB0sH/CmOH70fjHtSv+9yTKxYwFFSBjElCdcaU76kQELgdW97I69+02sRnxKbAiuGyJTRjbFCZMHWJvj+4tnceWKIe04MsndmgswMYSPHYnuexw7s0bS32M83MooQGGxI2LbyMd3cu+eqp6Mg405HXrEydn83c/+Rn/ftrrliHbywMcff3HWSU0uDjA0ox47t5+iJWdZsqqCqjw/W4nECg+KNIkHKrnhb1goQg6WgHjseuO0OfJFTqUbYNJQaZA1iHGIijNGSUZGsYD6sAK+oS4npoaqkWc5DDz8o1YE1VKo1rI0Za8Irxx+UjS6T42nyrru/dffHL7r6ovnTaYbMaRgQxIq48gvr4kwaM3u10jvK5jF4z1UttjT202mf0rSz0K7WxgtjXFkJ0zKzJSwLooxQLGAklC/b7wHWFKcp+++9h8f23UfNeSIbkD7J1hgpQ0zjEFP6kMgFkijgbImSKgX1xgpdu2bNqeNHH9Ju2tGxgZwrqnczYeaMR/zaodrqwcXDvyQiymk0Q+Yn3Zqqbb3cULwmdFs6UqubE0eOMjtzCKsLXDhwyKfHbhFjw+1xbUgVUw7g0HIuBAoq5WwHS+kHrGhpiQSCT1ETaI6uY9OFl7Jx04WYaICiyOkrCk5KJ12+PNaANWUNwViLtRYjJiRxTS584dabetnMXMKMrGx/V7uLJ5lNIyIJEmlX6za8+/avf31Qtm/3egZ0yJQPmPbebiWI7bWKwcEx18kjHnzkdpyZC/tOepvNH52fNesKW40ji1cJmaAFBofBo/gSZbaUjGr1qBb4PGOwAa+46iouXhvonTqKhoCpXczQHce5+eElhCHEBsQ4jDGP12tM37EH6Vft1ahIBPFgfcO65nuimZv/bLYVmW5zwgw3R4XBxEAWVgzWN0Q5LwW+0tcC/2w2QaWNTBfWsnSKhFSqcUQcx4w3k5C32+bEUvvrZ5818UvHuxPH1A5SBEKWZeA9pt83IIBYxRKwFFjJcdpDtM3LL2lwxVkdXPcx/nrXZ/js53fh54/xpsvG2Hauo5cuYSUQSSAySmQFZwXjDMZFGBchLsG4qhRUKbS6+ZOf+PBf4nu/kRepPXL0kBdTEA8YQqKBptHEdC8GYGzsWa4Bu3YJQGidyk3eDiaf1SSbYVS7eYu5aGCw+efve98f/JIe/ljtod/Z+8E8TqlW1slAVak5MFIHMfhgCQF8CKjP0NCj12sxPKBcONYjn5/nLz//99x67wNEkaP7pb/jta94NS/ZNMyt+4+y1LI06lUCMU4NxpTELiOKlZSELkpLkFMoB4e+/MHfPu8N7/79D//er/7SxSvi/P+YcEczQ+a8qQaqFWsKaZ0ZUdDyDunNHyBum+BPBNNbDEOSRTMh3PjQ8It+DVS++Kk7N1w6csfqwcFvMTQyIKODNVYNxaXTxJJ5S1EIIUDwQh4s7W6bbuUqEvOLHDxwhMPHjvDaV1yHi2P27t3L9x7az3VXjfO2c68nZA9SaVQwFmwUsMYTmYCzHofHaQ/jC6HX1mMnbWNJLxlXeOBPf/nKX/ef3bNBuwuvIkuw4/WY0EGbIzcCsG1beHYL4IYbgoL02q1PxEtHX2vi/GLE0e3ytXTV+D//2Vdv7wIMNJM09fXC2czZkOG7KaYqjA7QZ1QVfSKtQDBlibHR4VB3mFanh0Y1rCsRUsFRKCAJhpxzm/uJ7BFI4jKejfsptukPkwh9K54CPmZkYICaJIWA6t++0//J2g9OnkiP/+7KXnGt6/ZaPg0fTS55y53Lh0g8qwUg09NBQapX/vR+/epXr8iH00vywof6a993G8DuqSl37fR0kTjjarVygJURISC0MsOgOhyCalTOAvIWCZ6ggg9D2PRh2qfuZ8XKi7jo4pdxz/f20MtzxjdcwrmbXkjs76fbOooZaEAeyjo9BjFllqfiyxKm+hJjc4FmMxDlsyXes+0a855r37MIvHtKp8y0/Fb4Qc7rsz4RKweWqJTjXrjlB6bjeqanWTmxenb20SMzhmLC+C6xFsQSEJ/3s2Hp0wsNSOhPRjSsHshYnPsYzZF/xSuvuoItWy6jm6aMDgorqw/hH/j/SGo9iLJ+X3Af39AAWqKtXg3BCz43ZHmNjNV0zKZyoU+uVFVk165Js12mvSrCrp3mdPOFTte4Gtm1a7uZnLxARab1B2fM/MbvfvvGvHPqZaTHfLNm7WBNsdJFQh+sI8VojsVjpMBKwAoUeYdeGODCTRdzzvqVqCiPHJ5h3wN7SUwXm9QIWNRYFEcQi5cIMVWMrSO2CrZCQYU8VCEawjYGr/jV7ZtvXc5jnqABn/5pWaetHtBXWf9DisPC9LRG1RVZzgCpjJIPriBv1PCao6GH16wcS+YLHB6RPo1cA1IJiGR8+3CLPcfmASh8FTv0asRGGCCILZMuLCIWYyKcjbHOYZ1BrEUUdT6IIU9HKroIsGPHUzWZ5+IpSlPsYJpp4urAktDBhRbNatmfa8kRPKAYXQZIS+UxUvZxlVMSLWIH+0lMCT1of6RlaXuUQOg3mJXQtjWCOI+K69tJUW+sCGFu3XjtZF8Ap6UF6VklgO9vKU1ec2R4cWnWEdJFYpcgpt+81997gi0XXcBo6P9c9JvpAho8/RUnFCIiQsD1v47t9wdoORbNlBO0RMo5c4jgMTgXEbw/9eIXr5l/Jo8UfFoFMNkfJ1Ebio9n2RBZe0ax0kdEDaK2v0MLDFpCCAaEAkMXtEC1QItCEcSHAoNVkajf3x6jRIipYIzDm/IzxdvHoW1BUBU11hBybfXPLIBn6PC3Z+Qgt0rV3V0bcLRmKuKDUKgrB3MjoDmIlhmxlANbESnH1ORdWq1Zet0lCSE70e1lK4O3UqkMEiVNjBsgSupEUUScCE4M2HK8X0nONRhTGrbIGqyTg0/mLT2PTtIrTlaqjkqjKT6kqEYEVYKU8DMECkmw2rfp3uN9TLttwsJ8YXq99F8tzR/9i04WLjp6rPfZ5uDE+OpVFa3XvVQbQrVmCc4QedOfTVqW20QF+rV2I4Zq7G7tZ5Gmz/R9bgvg3snSbjcT/9hM2/VqjZFK0VlQJUgwDqsBxaOYsiFJLOoN3lvS1IZu5kzuk4O/9s5f/MimTZtS4MaXvuZX9y30GK8sZUEia8kFFwyxWqzavhCfdDZSOQ5UVANFyA8BbNmyTZ/zRxkCTPcd5+QVyT4hPFypWWxUVZH+DpWyAib9xyp1QfDBUXiD9wakcmLz5rJ3d2pqyhhb6UBCp5eT+0AopBxZ7CkTsH4zt0jZAoVBjbWmyLrtZtXsLUcs8PwQAIhOlQlPEVm+lySotTaIMU8580eehG8rpe1GnQoR1sYdVThx4gKZnp4OtXpj1kUJRVCCLoeipaRVy4F+T6ayi6LWRVjLgddet/Hhsg31eSMA4IbybyZGv2YMoiJGn0qJ6A+2EkTKThkx5fvWRlSSaBFg5cryc4YGh+92UQXBaDk7WkpyV3+kcTlVUZ6U9kuI44g4NjeJiN+5c6flGTwS/ZkQQHmwWyXbnWUsWOdKg68/DCFZjt3LQCiKY6r15B6AiYkRAahVKw87KyhqBCkxpOV+1f4VwuMVT1TVqM9JLF95yikTzxcBTE9LmJpSs/2ltYPO+OsrNSGIC7J8LMkyJ0gcqBBCIA8e74NxVhlsNu4GuPDCSgA4a93wd6PILAhi8txrYJkV4TBmebB3yaoocg1xXDWqvftXjbhv9GccheeVAMqoo9yeg1X9uDEhYGJJc2ilBUu9gqVUWeyVP/cKIQSrYowJmi2Or46/DXDkyBEPyPvf+7bH6vWBe0yU0ElT7WUF7axgsZsx385YbGe0Ojm9LBBUNI4ctUr00a1b13R27lT7TJ++/YzkAcu77tK17oZvHgwPmabbdLJbC2kRmbyISbtKd/E43dYRNJ3Fkob14wN29Xh0x5tfs+0IqExPS7hmasqJSPHO3/70t3s0r2538vDoyZYJJ3N8ULwvZ79FBiJndcWKYXvJZt/eelHtbwB5JqOfZ1QDREQnd6rdtElSWw/fbY7DyHhdh4eHGKjVaFRihptNVo6uZsWKtSTJgM4uQrst3xWRcM3Ujj5pdlu5i5Lm/nhgFa62UoyrEFnDYGOI1eNrWb92AxvWn8P6tWdrkjQ5tZDNJ0OVeUB37HjmBfCMnSk/OVniQiZ2bePBFKhVpWKUOMrwEgixxdTr5AMr8FlOu7P4Q4sj7dwGwWAkx2hBrT7M8PAqKpUKLhISqyRRSdYKoSP3nQzP+MI/4wK4t7/7ZK41XlCDoBIZg3UeTTwaleQsCUrmHD7xREUxCrByy5anLOBE0qod76X0io7WajWGmjUGBhxJbEhcQWTBUAa8sXTj5vETVWDxeS2A6WlUBJbuvLt666FhP9NaLIq8p2gh1ihGlMQJFdPT+dZSsX9uiYvGO8qTZlRv4wZuBF48djL541vmwv4ZKc4ZX8HxpIdLThJFEZGFxOUSvA9IIReMLha/+pZG73mvAVNTyPQ02ut0b+wt8ZoTx4/Z4DsQygGu1kh5TpgonazrvFiWvJ0DuObEvXIjsKWvCbPd6qEgC0b9UmVpyUA7RU2EjeIyKbMW1WAHGgkHo2Ivl00ugYqIPJ81oIR/R9bZDzZm50+FY8fO6+ZZvdGojhgTnIg6K75VhHBssOLD6tHq4cvPWf3FrwI33rjDwzTLY3AOLZ71uUsv6LYGKv5Fx+bTwTRPQ5JU42pjaMSH3FsbYZx2h4aSxzZccM5flbVfPS2zoP/pOsOuZ14HUbnmmhssfXvOyi0Ku8oQaXKSa07cK09wv3b4fyxxmpzcaU886XdLvOgJZ7383rZthNM5A+5Hvf5/s6vfdFyrNjQAAAAASUVORK5CYII=" alt="锡锡" />{streaming ? '润色中…' : 'AI润色'}
                </button>
              </div>
              <textarea className="v2t-inp-ta sum-ta" value={summary} onChange={(e) => setSummary(e.target.value)} />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 9 }}>
                <span className="v2t-tag ai">AI数据填报生成 · 请逐句核对</span>
                <button className="v2-btn ghost" style={{ height: 30 }} onClick={saveSummary}>保存修改</button>
              </div>
            </div>
            )}
            {hasSummary ? (
              <WarnBar>导出文件为官方原版式 Word：内容仅写入基本信息与本人总结，主管领导评鉴等意见区保持空白，需线下手写签署。AI 生成内容请核对后使用。</WarnBar>
            ) : isCustom ? (
              <WarnBar>本模板为自定义表单：仅导出 PDF（浏览器打印「存储为 PDF」），版式与当前预览一致；AI 起草的栏位请逐句核对修改后再导出。</WarnBar>
            ) : (
              <WarnBar>导出文件为官方原版式 Word：项目信息与选项将写入原版式表格，承诺与审批签章区保持空白，需线下手写签署。请核对后再导出。</WarnBar>
            )}
          </div>
          <div className="v2t-pv-sticky">
            <div className="v2t-card">
              <div className="pc-head">
                <div className="pc-t">导出预览<span className="v2t-cnt">{isCustom ? 'A4 · 表单版式' : 'A4 · 原版式'}</span></div>
              </div>
              <PreviewDoc tpl={tpl} fields={fields} summary={summary} khnf={khnf}
                withOpinions={tpl?.name === '年度考核登记表'} />
              <div className="v2t-doc-note">{isCustom ? '栏目与顺序按 OCR 识别结果展示 · 导出后请核对' : isKhDoc ? '意见与签章区不参与 AI 填报，导出后线下完成' : '承诺与审批签章区不参与填报，导出后线下完成'}</div>
            </div>
            <div className="v2t-actions" style={{ marginTop: 14 }}>
              <button className="v2-btn ghost" onClick={leaveStep4}><Icon name="back" size={13} />返回修改素材</button>
              <div style={{ display: 'flex', gap: 10 }}>
                <div style={{ position: 'relative' }}>
                  <button className="v2-btn ghost" onClick={() => setExpMenu(!expMenu)} disabled={exporting}>
                    <Icon name="download" size={14} />{exporting ? '生成中…' : '导出'}<span style={{ fontSize: 10, marginLeft: 4 }}>▾</span>
                  </button>
                  {expMenu && (
                    <>
                      <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setExpMenu(false)} />
                      <div className="v2t-exp-menu">
                        {tpl?.hasFile && (
                          <button className="v2t-exp-item" onClick={() => pickExport(exportWord)}>
                            <Icon name="download" size={14} /><span><b>Word 文档</b><small>.docx · 官方原版式 · {hasSummary ? '意见区' : '签章区'}留白线下签署</small></span>
                          </button>
                        )}
                        <button className="v2t-exp-item" onClick={() => pickExport(exportPdf)}>
                          <Icon name="doclog" size={14} /><span><b>PDF</b><small>打印面板「存储为 PDF」· 版式与预览一致</small></span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
                <button className="v2-btn primary" onClick={finish}>完成</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {askDraft && (
        <Modal
          title="该栏目已有内容"
          width={460}
          onClose={() => setAskDraft(null)}
          footer={
            <>
              <button className="v2-btn ghost" onClick={() => setAskDraft(null)}>取消</button>
              <button className="v2-btn" onClick={() => { const d = askDraft; setAskDraft(null); runAiMaterial(d.f, d.cur); }}>继续生成</button>
            </>
          }
        >
          <p style={{ fontSize: 13, color: 'var(--p-t2)', lineHeight: 1.9, margin: 0 }}>
            「{askDraft.f.label}」已有内容。AI 建议将要点追加在末尾（不覆盖已写内容），是否继续生成？
          </p>
        </Modal>
      )}
    </div>
  );
}

/* ---------- 我的填报记录（独立页面：#/teacher/form/{模板id}/records） ---------- */
export function FormRecords({ tplId, user, toast, onExit, openRecord }) {
  const isAll = !tplId || tplId === 'all';
  const [tpl, setTpl] = useState(isAll ? { name: '' } : null);
  const [records, setRecords] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (isAll) return;
    listTemplates().then((list) => setTpl((list || []).find((t) => t.id === tplId) || null)).catch(() => {});
  }, [tplId, isAll]);

  const loadRecords = useCallback(() => {
    if (!tpl) return;
    setErr(''); setRecords(null);
    const params = { page: 1, size: 100 };
    if (!isAll) params.tplName = tpl.name;
    pageRecords(params).then((j) => setRecords(j?.records || []))
      .catch((e) => { setErr(e.message || '加载失败'); setRecords([]); });
  }, [tpl, isAll]);
  useEffect(() => { loadRecords(); }, [loadRecords]);

  const delRec = async (id) => {
    if (!(await confirmDialog({ title: '删除填报记录', text: '确定删除该填报记录？删除后不可恢复。', okText: '删除', danger: true }))) return;
    try { await deleteRecord(id); toast('记录已删除'); loadRecords(); } catch (e) { toast(e.message || '删除失败'); }
  };
  /* 已完成记录：下载原版式 Word（与向导「导出」同一条链路） */
  const exportRec = (r) => {
    const token = localStorage.getItem('user_token') || localStorage.getItem('admin_token') || '';
    fetch(`${apiBase}/form/records/${r.id}/export?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.msg || '下载失败'); }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `${r.name || '填报文件'}.docx`;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        toast('已下载 Word · 意见与签章区留白线下签署');
      }).catch((e) => toast(e.message || '下载失败'));
  };
  const stTag = (s) => (s === 'done' ? <span className="v2t-tag green">已完成</span>
    : s === 'todo' ? <span className="v2t-tag amber">待补充</span> : <span className="v2t-tag blue">进行中</span>);

  return (
    <div className="v2-body v2t-body">
      <a className="v2t-back" onClick={onExit} role="button" tabIndex={0}><Icon name="back" size={14} />返回教师工作台</a>
      <div className="v2t-wiz-title">{isAll ? '智能填报记录' : '我的填报记录'}<span className="chip-tpl">{isAll ? '全部模板' : (tpl?.name || '智能填报')}</span></div>
      {!tpl ? <XixiLoading text="AI加载数据中" />
        : records === null ? <XixiLoading text="AI加载数据中" />
          : err ? <div className="v2-empty">加载失败：{err}</div>
            : records.length === 0 ? <div className="v2-empty">{isAll ? '还没有填报记录，从教师工作台选表填报后会出现在这里' : '本表还没有填报记录，从教师工作台选这张表填报后会出现在这里'}</div>
              : <div className="v2t-tbl-wrap">
                  <table>
                    <thead><tr>
                      <th>记录</th><th>模板</th><th>填报教师</th><th>进度</th><th>状态</th><th>创建时间</th><th>更新时间</th><th style={{ width: 150 }}>操作</th>
                    </tr></thead>
                    <tbody>
                      {records.map((r) => (
                        <tr key={r.id}>
                          <td style={{ color: 'var(--aink)', fontWeight: 600 }}>{r.name}</td>
                          <td>{r.templateName}</td><td>{r.teacherName}</td>
                          <td className="num">{r.fillCount} / {r.totalCount}</td>
                          <td>{stTag(r.status)}</td>
                          <td>{r.createdAt}</td>
                          <td>{r.updatedAt}</td>
                          <td>
                            <span className="v2t-link" onClick={() => openRecord(r.id)}>继续填报</span>
                            {r.status === 'done' && <span className="v2t-link" onClick={() => exportRec(r)}>下载</span>}
                            <span className="v2t-link danger" onClick={() => delRec(r.id)}>删除</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>}
    </div>
  );
}

/* ---------- 频道容器（按子路由分发） ---------- */
export default function V2Teacher({ user, requireLogin, toast, wizard, onExitWizard, openRecordId, openWizard, onStartFill, onNav, initialTplId, initialStep, recordsTplId, resolved, office }) {
  if (office) {
    if (office.records) return <OfficeRecordsPage user={user} />;
    return <OfficeChatPage user={user} requireLogin={requireLogin} toast={toast} onStartFill={onStartFill} initialId={office.id} initialQ={office.q} />;
  }
  if (recordsTplId) {
    if (!user) {
      return (
        <div className="v2-body v2t-body">
          <a className="v2t-back" onClick={() => onNav('teacher')} role="button" tabIndex={0}>
            <Icon name="back" size={14} />返回教师工作台
          </a>
          <div className="v2-empty">智能填报需要登录后使用，请先通过统一身份认证登录</div>
        </div>
      );
    }
    return <FormRecords tplId={recordsTplId} user={user} toast={toast} onExit={onExitWizard} openRecord={openWizard} />;
  }
  if (wizard && !user) {
    return (
      <div className="v2-body v2t-body">
        <a className="v2t-back" onClick={() => onNav('teacher')} role="button" tabIndex={0}>
          <Icon name="back" size={14} />返回教师工作台
        </a>
        <div className="v2-empty">智能填报需要登录后使用，请先通过统一身份认证登录</div>
      </div>
    );
  }
  if (wizard) return <FormWizard user={user} toast={toast} onExit={onExitWizard} openRecordId={openRecordId} initialTplId={initialTplId} initialStep={initialStep} />;
  return <TeacherHome user={user} requireLogin={requireLogin} toast={toast} openWizard={openWizard} onStartFill={onStartFill} onNav={onNav} resolved={resolved} />;
}
