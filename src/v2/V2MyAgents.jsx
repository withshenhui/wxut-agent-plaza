import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import * as myAgentApi from '../api/myAgent';
import { Icon, AgentAvatar, XixiLoading, Modal, confirmDialog, Select } from './ui.jsx';

/* ============ 我的智能体 ============
   普通用户（具备 agent.create 权限）创建并管理轻量知识库问答智能体：
   默认仅自己可见可对话；提交上架审核仅限管理员（admin / admin.agent），审核通过后进入广场。
   需要工作流 / 工具调用 / MCP 的复杂智能体请前往「智能体开发平台」（Dify）。 */

const STATUS_META = {
  private: { label: '未提交', cls: 'blue' },
  pending: { label: '待审核', cls: 'amber' },
  published: { label: '已上架广场', cls: 'green' },
  rejected: { label: '已驳回', cls: 'red' },
};

const ICON_CHOICES = [
  'robot', 'book', 'cap', 'briefcase', 'chart', 'clipboard',
  'grad', 'heart', 'shield', 'search', 'doclog', 'spark',
  'scale', 'globe', 'building', 'flask',
];

const VIS_LABEL = { private: '个人库', dept: '部门库', public: '公开库' };

function MyAgentModal({ agent, kbOptions, onClose, onSave }) {
  const isEdit = !!agent.id;
  const [f, setF] = useState({
    name: agent.name || '',
    icon: agent.icon || 'robot',
    description: agent.description || '',
    suggest: Array.isArray(agent.suggest) ? agent.suggest.join('|') : (agent.suggest || ''),
    systemPrompt: agent.systemPrompt || '',
    kbIds: agent.kbIds || '',
  });
  const [kbq, setKbq] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const selected = String(f.kbIds || '').split(',').map((s) => s.trim()).filter(Boolean);
  const toggleKb = (id) => {
    const sid = String(id);
    const next = selected.includes(sid) ? selected.filter((x) => x !== sid) : [...selected, sid];
    set('kbIds', next.join(','));
  };
  const kw = kbq.trim().toLowerCase();
  const shown = (kbOptions || []).filter((k) => !kw || String(k.name || '').toLowerCase().includes(kw)
    || String(k.description || '').toLowerCase().includes(kw));

  const submit = async () => {
    if (busy) return;
    if (!f.name.trim()) { setErr('请填写智能体名称'); return; }
    if (!selected.length) { setErr('请至少绑定一个知识库，智能体将依据知识库内容回答'); return; }
    setErr(''); setBusy(true);
    try {
      const payload = {
        name: f.name.trim(),
        icon: f.icon,
        description: f.description.trim(),
        suggest: f.suggest.replace(/\n+/g, '|').split('|').map((s) => s.trim()).filter(Boolean).join('|'),
        systemPrompt: f.systemPrompt.trim(),
        kbIds: selected.join(','),
      };
      await onSave(payload);
    } catch (e) {
      setErr(e.message || '保存失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={isEdit ? `编辑智能体 · ${agent.name}` : '新建智能体'} onClose={onClose} width={720}
      footer={<>
        <button className="v2-btn ghost" onClick={onClose}>取消</button>
        <button className="v2-btn" onClick={submit} disabled={busy}>{busy ? '保存中…' : '保存'}</button>
      </>}>
      {err && <div className="v2-notice warn" style={{ marginBottom: 12 }}><span style={{ flexShrink: 0 }}><Icon name="warn" size={15} /></span><span>{err}</span></div>}
      <div className="v2-fm-row">
        <span className="v2-fm-label req">名称</span>
        <div className="v2-fm-body">
          <input className="v2-fm-i" value={f.name} maxLength={60} onChange={(e) => set('name', e.target.value)} placeholder="例如：教务办事助手" />
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">图标</span>
        <div className="v2-fm-body">
          <div className="ma-ic-grid">
            {ICON_CHOICES.map((ic) => (
              <button key={ic} type="button" title={ic}
                className={`ma-ic-btn${f.icon === ic ? ' on' : ''}`}
                onClick={() => set('icon', ic)}>
                <Icon name={ic} size={18} />
              </button>
            ))}
          </div>
          <div className="v2-fm-hint">选择智能体在广场与对话中的头像图标</div>
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">简介</span>
        <div className="v2-fm-body">
          <textarea className="v2-fm-i" rows={2} maxLength={500} value={f.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="一句话说明它能帮你查什么（显示在广场卡片上）" />
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">推荐问题</span>
        <div className="v2-fm-body">
          <input className="v2-fm-i" value={f.suggest} onChange={(e) => set('suggest', e.target.value)}
            placeholder="用 | 分隔多个问题，例如：请假流程是什么？| 报销需要哪些材料？" />
          <div className="v2-fm-hint">对话页输入框会轮换展示这些问题，帮助使用者快速提问</div>
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label">系统提示词</span>
        <div className="v2-fm-body">
          <textarea className="v2-fm-i" rows={4} maxLength={2000} value={f.systemPrompt}
            onChange={(e) => set('systemPrompt', e.target.value)}
            placeholder="可选：定义助手的角色、语气与回答重点，例如「你是教务处的办事助手，回答简洁，优先给出办理步骤」" />
          <div className="v2-fm-hint">平台会强制追加安全底线：仅依据参考资料回答、用 [编号] 标注依据、资料不足时如实说明，自定义内容无法覆盖该底线</div>
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label req">绑定知识库</span>
        <div className="v2-fm-body">
          <div className="ma-kb-tools">
            <input className="v2-fm-i" value={kbq} onChange={(e) => setKbq(e.target.value)}
              placeholder="搜索知识库名称 / 说明" />
            <span className="ma-kb-count">已选 {selected.length} 个</span>
          </div>
          <div className="ma-kb-list">
            {shown.length === 0 && <div className="ma-kb-empty">{kbOptions === null ? '正在加载你可用的知识库…' : '没有匹配的知识库'}</div>}
            {shown.map((k) => {
              const on = selected.includes(String(k.id));
              return (
                <label key={k.id} className={`ma-kb-row${on ? ' on' : ''}`}>
                  <input type="checkbox" checked={on} onChange={() => toggleKb(k.id)} />
                  <div className="ma-kb-main">
                    <div className="ma-kb-name">
                      {k.name}
                      <span className={`tag ${k.visibility === 'dept' ? 'amber' : 'blue'}`}>
                        {VIS_LABEL[k.visibility] || k.visibility}
                      </span>
                    </div>
                    <div className="ma-kb-sub">
                      {k.description || '—'} · {k.fileCount || 0} 文件{k.chunkCount ? ` · ${k.chunkCount} 块` : ''}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
          <div className="v2-fm-hint">
            个人智能体仅可选择你有权访问的个人库或部门库（不能选择公开库）。提交上架后，管理员审核通过，所有登录用户可通过该智能体检索这些知识库内容，请勿绑定不宜公开的资料。
            没有合适的库？先到「知识库中心」创建个人库或部门库并上传资料。
          </div>
        </div>
      </div>
    </Modal>
  );
}


function SubmitApplyModal({ agent, user, cats, onClose, onSave }) {
  const [reason, setReason] = useState(agent.submitReason || '');
  const [audience, setAudience] = useState(agent.submitAudience || '');
  const [categoryId, setCategoryId] = useState(agent.categoryId || '');
  const [scopeType, setScopeType] = useState(agent.submitScopeType === 'college' && user && user.collegeId ? 'college' : 'all');
  const [commit, setCommit] = useState(false);
  const canCollege = !!(user && user.collegeId);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    if (busy) return;
    const r = reason.trim(); const au = audience.trim();
    if (!r) { setErr('请填写上架说明'); return; }
    if (r.length > 500) { setErr('上架说明不超过 500 字'); return; }
    if (!au) { setErr('请填写适用对象与使用场景'); return; }
    if (au.length > 300) { setErr('适用对象与使用场景不超过 300 字'); return; }
    if (!categoryId) { setErr('请选择申请分类'); return; }
    if (!commit) { setErr('请确认公开内容承诺'); return; }
    setErr(''); setBusy(true);
    try {
      await onSave({ reason: r, audience: au, commit: true, categoryId: Number(categoryId), scopeType: (scopeType === 'college' && canCollege) ? 'college' : 'all' });
    } catch (e) {
      setErr(e.message || '提交失败');
      setBusy(false);
    }
  };
  return (
    <Modal title={`提交上架审核 · ${agent.name}`} onClose={onClose} width={660}
      footer={<>
        <button className="v2-btn ghost" onClick={onClose}>取消</button>
        <button className="v2-btn" onClick={submit} disabled={busy}>{busy ? '提交中…' : '提交审核'}</button>
      </>}>
      {err && <div className="v2-notice warn" style={{ marginBottom: 12 }}><span style={{ flexShrink: 0 }}><Icon name="warn" size={15} /></span><span>{err}</span></div>}
      <div className="v2-fm-row">
        <span className="v2-fm-label req">上架说明</span>
        <div className="v2-fm-body">
          <textarea className="v2-fm-i" rows={3} maxLength={500} value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="请简要说明这个智能体的用途，以及申请上架到广场的理由" />
          <div className="v2-fm-hint">将展示给管理员作为审核依据，最多 500 字</div>
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label req">适用对象与使用场景</span>
        <div className="v2-fm-body">
          <textarea className="v2-fm-i" rows={2} maxLength={300} value={audience}
            onChange={(e) => setAudience(e.target.value)}
            placeholder="例如：面向本学院教职工，用于查询教学管理制度与办事流程" />
          <div className="v2-fm-hint">说明谁会在什么场景下使用，帮助管理员判断内容是否适合公开，最多 300 字</div>
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label req">分类</span>
        <div className="v2-fm-body">
          <Select value={categoryId} onChange={setCategoryId}
            options={(cats || []).map((c) => ({ value: c.id, label: c.label }))}
            placeholder={(cats && cats.length) ? '请选择分类' : '分类加载中…'} style={{ width: '100%' }} />
          <div className="v2-fm-hint">选择智能体在广场中的分类归属，管理员审核时可调整</div>
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label req">开放范围</span>
        <div className="v2-fm-body">
          <div className="ma-scope-opts">
            <label className={`ma-scope-opt${scopeType === 'all' ? ' on' : ''}`}>
              <input type="radio" name="maApplyScope" checked={scopeType === 'all'} onChange={() => setScopeType('all')} />
              <div>
                <div className="ma-scope-t">全校公开</div>
                <div className="ma-scope-d">审核通过后，所有登录用户都能在广场看到并使用该智能体</div>
              </div>
            </label>
            <label className={`ma-scope-opt${scopeType === 'college' ? ' on' : ''}${!canCollege ? ' disabled' : ''}`}>
              <input type="radio" name="maApplyScope" checked={scopeType === 'college'} disabled={!canCollege} onChange={() => setScopeType('college')} />
              <div>
                <div className="ma-scope-t">仅本学院{user && user.collegeName ? `（${user.collegeName}）` : ''}</div>
                <div className="ma-scope-d">{canCollege ? '审核通过后，仅与你同学院的登录用户可见可用，其他学院看不到' : '当前账号未归属学院，暂不能选择仅本学院开放'}</div>
              </div>
            </label>
          </div>
          <div className="v2-fm-hint">最终开放范围以管理员审核结果为准；管理员可将「全校公开」缩小为「仅本学院」，不会扩大范围。</div>
        </div>
      </div>
      <div className="v2-fm-row">
        <span className="v2-fm-label req">公开内容承诺</span>
        <div className="v2-fm-body">
          <label className="ma-commit">
            <input type="checkbox" checked={commit} onChange={(e) => setCommit(e.target.checked)} />
            <span>我已确认本次绑定的知识库内容不含敏感信息、个人隐私或不宜公开的资料，并知悉审核通过后，开放范围内（全校或本学院）的登录用户可通过该智能体检索这些知识库内容。</span>
          </label>
        </div>
      </div>
      <div className="v2-notice blue">
        <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
        <span>提交后卡片会显示「待审核」，管理员审核结果会更新在本页。</span>
      </div>
    </Modal>
  );
}

export default function V2MyAgents({ user, toast }) {
  const canDev = !!(user && Array.isArray(user.perms) && user.perms.includes('dev.entry'));
  // 提交上架审核仅限管理员（role=admin 或具备 admin.agent 权限点）；普通用户可自建自管智能体但不能提交上架
  const canSubmitReview = !!(user && (user.role === 'admin' || (user.perms || []).includes('admin.agent')));
  const navigate = useNavigate();
  const location = useLocation();
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [kbOptions, setKbOptions] = useState(null);
  const [cats, setCats] = useState([]);
  const [edit, setEdit] = useState(null); // null | {} 新建 | agent 编辑
  const [submitTarget, setSubmitTarget] = useState(null); // 提交上架审核表单

  const load = useCallback(() => {
    myAgentApi.listMyAgents()
      .then((d) => { setList(Array.isArray(d) ? d : []); setErr(''); })
      .catch((e) => { setList([]); setErr(e.message || '加载失败'); });
  }, []);
  const loadKbs = useCallback(() => {
    myAgentApi.listMyKbOptions()
      .then((d) => setKbOptions(Array.isArray(d) ? d : []))
      .catch(() => setKbOptions([]));
  }, []);
  useEffect(() => { load(); loadKbs(); }, [load, loadKbs]);
  useEffect(() => {
    myAgentApi.listCategories().then((d) => setCats(Array.isArray(d) ? d : [])).catch(() => setCats([]));
  }, []);
  // 从知识库中心「新建智能体」入口进入时自动打开创建弹窗
  useEffect(() => {
    if (new URLSearchParams(location.search).get('new') === '1') {
      setEdit({});
      navigate('/myagents', { replace: true });
    }
  }, [location.search]);

  const save = async (payload) => {
    if (edit && edit.id) {
      await myAgentApi.updateMyAgent(edit.id, payload);
      toast('已保存修改');
    } else {
      await myAgentApi.createMyAgent(payload);
      toast('已创建，现在可以点击「对话测试」验证效果');
    }
    setEdit(null);
    load();
  };

  const del = async (a) => {
    if (!(await confirmDialog({ title: '删除智能体', text: `确认删除「${a.name}」？删除后不可恢复。`, okText: '删除', danger: true }))) return;
    try { await myAgentApi.deleteMyAgent(a.id); toast('已删除'); load(); } catch (e) { toast('删除失败：' + e.message); }
  };

  const scopeText = (type, cname) => (type === 'college' ? `仅本学院${cname ? '（' + cname + '）' : ''}` : '全校公开');
  const submitApply = async (a, form) => {
    await myAgentApi.submitMyAgent(a.id, form);
    toast('已提交审核，可在本页查看审批状态');
    setSubmitTarget(null);
    load();
  };

  const withdraw = async (a) => {
    const publishing = a.publishStatus === 'published';
    if (!(await confirmDialog({
      title: publishing ? '撤回下架' : '撤回审核',
      text: publishing ? `确认撤回「${a.name}」？撤回后广场立即不再展示，仅你自己可见。` : `确认撤回「${a.name}」的上架申请？`,
      okText: '确认撤回', danger: publishing,
    }))) return;
    try { await myAgentApi.withdrawMyAgent(a.id); toast(publishing ? '已下架，仅自己可见' : '已撤回审核'); load(); } catch (e) { toast('操作失败：' + e.message); }
  };

  return (
    <>
      <div className="v2-sec-head kbx-head">
        <div>
          <h2>我的智能体</h2>
          <p>用个人库 / 部门库搭一个专属问答助手 —— 默认仅自己可见{canSubmitReview ? '，提交后可在本页随时查看审批状态' : '，仅你自己可对话'}</p>
        </div>
        <button className="btn-primary" onClick={() => setEdit({})}>
          <Icon name="plus" size={13} /> 新建智能体
        </button>
      </div>
      <div className="v2-body">
        <div className="v2-notice blue">
          <span style={{ flexShrink: 0, marginTop: 2 }}><Icon name="info" size={15} /></span>
          <span>
            {canSubmitReview
              ? '这里的智能体是「轻量知识库问答」助手：用个人库或部门库搭建 → 点击「提交上架」申请 → 管理员审核通过后出现在广场；卡片上会显示当前审批状态。'
              : '这里的智能体是「轻量知识库问答」助手：用个人库或部门库搭建，默认仅自己可见、仅自己可对话；提交上架审核由管理员操作，普通用户暂不支持提交。'}
            {canDev && <>需要工作流、多步骤编排、调用外部工具/API 或 MCP 的复杂智能体，请前往「智能体开发平台」。</>}
          </span>
        </div>
        {list === null && <XixiLoading text="锡锡正在加载你的智能体…" />}
        {err && <div className="v2-empty">{err}</div>}
        {list && !err && list.length === 0 && (
          <div className="v2-empty" style={{ padding: '48px 20px' }}>
            还没有自己的智能体，点击右上角「新建智能体」，绑定你创建的知识库开始使用
          </div>
        )}
        {list && list.length > 0 && (
          <div className="kbx-grid">
            {list.map((a) => {
              const st = STATUS_META[a.publishStatus] || STATUS_META.private;
              const canSubmit = a.publishStatus === 'private' || a.publishStatus === 'rejected';
              return (
                <div key={a.id} className="kbx-card ma-card">
                  <div className="kbx-card-top">
                    <div className="kbx-ic private"><AgentAvatar agent={a} size={22} /></div>
                    <div className="ma-status-pill">
                      <span className="ma-status-l">审批状态</span>
                      <span className={`tag ${st.cls}`}>{st.label}</span>
                    </div>
                  </div>
                  <div className="kbx-card-t">{a.name}</div>
                  <div className="kbx-card-d">{a.description || '—'}</div>
                  <div className="ma-kb-tags">
                    {(a.kbNames || []).length
                      ? (a.kbNames || []).map((n, i) => <span key={i} className="ma-kb-chip">{n}</span>)
                      : <span className="ma-kb-chip muted">未绑定知识库</span>}
                  </div>
                  {a.publishStatus === 'private' && (
                    <div className="kbx-card-m">{canSubmitReview ? '当前仅自己可见，点击「提交上架」申请在广场公开' : '当前仅自己可见，仅你自己可对话；如需上架广场请联系管理员'}</div>
                  )}
                  {a.publishStatus === 'rejected' && (
                    <div className="kbx-card-m">{canSubmitReview ? '审核未通过，请根据驳回原因修改后重新提交' : '审核未通过，当前仅自己可见'}</div>
                  )}
                  {a.publishStatus === 'rejected' && a.reviewNote && (
                    <div className="ma-reject">驳回原因：{a.reviewNote}</div>
                  )}
                  {a.publishStatus === 'pending' && (
                    <div className="kbx-card-m">已提交，等待管理员审核（申请分类：{a.categoryName || '—'}；申请开放范围：{scopeText(a.submitScopeType, a.submitScopeCollegeName)}）；审核结果会更新在本卡片</div>
                  )}
                  {a.publishStatus === 'published' && (
                    <div className="kbx-card-m">审核通过，已上架广场（{a.visitCount || 0} 次访问，分类：{a.categoryName || '—'}，开放范围：{scopeText(a.scopeType, a.scopeCollegeName)}）· 再次编辑会自动下架{canSubmitReview ? '，需重新填写上架说明提交审核' : ''}</div>
                  )}
                  <div className="ma-actions">
                    <button className="v2-link" onClick={() => navigate(`/chat/${a.id}`)}>对话测试</button>
                    <button className="v2-link" onClick={() => setEdit(a)}>编辑</button>
                    {canSubmitReview && canSubmit && <button className="v2-link" onClick={() => setSubmitTarget(a)}>提交上架</button>}
                    {(a.publishStatus === 'pending' || a.publishStatus === 'published') && (
                      <button className="v2-link" onClick={() => withdraw(a)}>{a.publishStatus === 'published' ? '撤回下架' : '撤回审核'}</button>
                    )}
                    <button className="v2-link danger" onClick={() => del(a)}>删除</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {edit && (
        <MyAgentModal agent={edit} kbOptions={kbOptions} onClose={() => setEdit(null)} onSave={save} />
      )}
      {submitTarget && canSubmitReview && (
        <SubmitApplyModal agent={submitTarget} user={user} cats={cats} onClose={() => setSubmitTarget(null)} onSave={(form) => submitApply(submitTarget, form)} />
      )}
    </>
  );
}
