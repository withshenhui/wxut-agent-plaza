import React, { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  listCapItems, getCapItem, getCapTokenCurrent, resetCapToken,
} from '../api/cap';
import {
  setCaps, renderListPage, renderDetailPage, setTokenCtx, modalHtml, modalTitleOf,
  copyStore, state as viewState,
} from './capView';
import { renderGuidePage } from './capGuide';

/** 剪贴板写入（HTTPS 用 Clipboard API，其余回退 execCommand） */
function writeClipboard(text, done, fail) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done, fail));
  } else {
    fallbackCopy(text, done, fail);
  }
}

function fallbackCopy(text, done, fail) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  ta.style.top = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  document.body.removeChild(ta);
  if (ok) done(); else fail();
}

/**
 * V2 插件广场（仅管理员可见，入口/守卫/接口均由后端与注册表双重限制）。
 * 页面 DOM 由 capView.js 渲染（与原型一致），本组件负责数据加载、令牌上下文与事件转发。
 */
export default function V2Capability({ toast, admin = true }) {
  const location = useLocation();
  const m = location.pathname.match(/^\/cap\/([^/]+)/);
  const isGuide = !!(m && m[1] === 'guide');
  const detailId = m && !isGuide ? decodeURIComponent(m[1]) : '';
  const rootRef = useRef(null);
  const searchCaret = useRef(null);
  const [, setTick] = useState(0);
  const rerender = useCallback(() => setTick((t) => t + 1), []);

  const [listLoaded, setListLoaded] = useState(false);
  const [listErr, setListErr] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErr, setDetailErr] = useState('');
  const [modal, setModal] = useState('');
  const [busy, setBusy] = useState(false);

  // 列表：管理员一次拉全量（22 条量级），本地筛选/分页/搜索；普通教师仅访问操作指南，不请求管理员目录
  useEffect(() => {
    if (!admin) { setListLoaded(true); return undefined; }
    let alive = true;
    listCapItems({ page: 1, pageSize: 100 })
      .then((d) => {
        if (!alive) return;
        setCaps((d && d.items) || []);
        setListLoaded(true);
      })
      .catch((e) => {
        if (!alive) return;
        setListErr((e && e.message) || '能力列表加载失败');
        setListLoaded(true);
      });
    return () => { alive = false; };
  }, [admin]);

  // 路由切换：清空详情端客户端页签 / 关闭弹窗
  useEffect(() => {
    viewState.detailClient = null;
    setModal('');
  }, [detailId]);

  // 操作指南页：拉取当前管理员个人接入令牌，自动填入各平台配置块
  useEffect(() => {
    if (!isGuide) return undefined;
    let alive = true;
    setDetail(null); setDetailErr(''); setDetailLoading(false);
    getCapTokenCurrent()
      .then((info) => {
        if (!alive) return;
        setTokenCtx({
          token: info.token,
          tokenMasked: info.tokenMasked,
          expiresAt: info.expiresAt,
          boundUser: info.boundUser,
          lastUsedAt: info.lastUsedAt,
          status: info.status,
          dataScope: info.dataScope,
          scopeLabel: info.scopeLabel,
          collegeName: info.collegeName,
          role: info.role,
        });
        rerender();
      })
      .catch(() => { if (alive) rerender(); });
    return () => { alive = false; };
  }, [isGuide, rerender]);

  // 操作指南页：滚动时高亮左侧目录当前章节
  useEffect(() => {
    if (!isGuide) return undefined;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const root = rootRef.current;
        if (!root) return;
        const secs = root.querySelectorAll('.capg-sec');
        if (!secs.length) return;
        const offset = window.innerWidth <= 1000 ? 124 : 92;
        let cur = secs[0].id;
        secs.forEach((el) => { if (el.getBoundingClientRect().top <= offset) cur = el.id; });
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
          cur = secs[secs.length - 1].id;
        }
        root.querySelectorAll('[data-guide-jump]').forEach((b) => {
          b.classList.toggle('on', b.getAttribute('data-guide-jump') === cur);
        });
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [isGuide, listLoaded]);

  // 详情：列表就绪后拉取详情（含当前管理员个人接入令牌），写入令牌上下文
  useEffect(() => {
    if (!detailId) {
      setDetail(null); setDetailErr(''); setDetailLoading(false);
      return;
    }
    if (!listLoaded) return;
    let alive = true;
    setDetail(null); setDetailErr(''); setDetailLoading(true);
    getCapItem(detailId)
      .then((d) => {
        if (!alive) return;
        setDetail(d);
        setDetailLoading(false);
        getCapTokenCurrent()
          .then((info) => {
            if (!alive) return;
            setTokenCtx({ ...info, expiresAt: info.expiresAt || d.tokenExpiresAt });
            rerender();
          })
          .catch(() => {
            if (!alive) return;
            setTokenCtx({
              token: d.token,
              tokenMasked: d.tokenMasked,
              expiresAt: d.tokenExpiresAt,
              boundUser: d.boundUser,
              lastUsedAt: d.lastUsedAt,
              status: 'active',
            });
          });
      })
      .catch((e) => {
        if (!alive) return;
        setDetailErr((e && e.message) || '能力不存在或已下架');
        setDetailLoading(false);
      });
    return () => { alive = false; };
  }, [detailId, listLoaded]);

  // 搜索输入后保持光标位置与焦点
  useLayoutEffect(() => {
    if (searchCaret.current == null) return;
    const el = rootRef.current && rootRef.current.querySelector('#capSearch');
    if (el) {
      el.focus();
      try { el.setSelectionRange(searchCaret.current, searchCaret.current); } catch (e) { /* noop */ }
    }
    searchCaret.current = null;
  });

  // 弹窗 ESC 关闭
  useEffect(() => {
    if (!modal) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setModal(''); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  const showToast = useCallback((msg) => {
    if (typeof toast === 'function') toast(msg);
  }, [toast]);

  const openModal = useCallback(async (type) => {
    setModal(type);
    if (type === 'myaccess') {
      try {
        const info = await getCapTokenCurrent();
        setTokenCtx({
          token: info.token,
          tokenMasked: info.tokenMasked,
          expiresAt: info.expiresAt,
          boundUser: info.boundUser,
          lastUsedAt: info.lastUsedAt,
          status: info.status,
          dataScope: info.dataScope,
          scopeLabel: info.scopeLabel,
          collegeName: info.collegeName,
          role: info.role,
        });
        rerender();
      } catch (e) {
        showToast((e && e.message) || '令牌信息加载失败');
      }
    }
  }, [rerender, showToast]);

  const doResetToken = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const info = await resetCapToken();
      setTokenCtx({
        token: info.token,
        tokenMasked: info.tokenMasked,
        expiresAt: info.expiresAt,
        boundUser: info.boundUser,
        lastUsedAt: info.lastUsedAt,
        status: info.status,
      });
      rerender();
      showToast('已重置个人接入令牌，旧令牌立即失效');
    } catch (e) {
      showToast((e && e.message) || '重置令牌失败');
    } finally {
      setBusy(false);
    }
  }, [busy, rerender, showToast]);

  const onClick = (e) => {
    const t = e.target && e.target.closest
      ? e.target.closest('[data-tab],[data-filter],[data-reset],[data-page],[data-client],[data-copy-key],[data-open-modal],[data-cap-action],[data-guide-jump]')
      : null;
    if (!t || !rootRef.current || !rootRef.current.contains(t)) return;

    if (t.hasAttribute('data-guide-jump')) {
      const id = t.getAttribute('data-guide-jump');
      const el = document.getElementById(id);
      if (el) {
        const offset = window.innerWidth <= 1000 ? 116 : 78;
        const top = el.getBoundingClientRect().top + window.scrollY - offset;
        try { window.scrollTo({ top, behavior: 'smooth' }); } catch (err) { window.scrollTo(0, top); }
        if (rootRef.current) {
          rootRef.current.querySelectorAll('[data-guide-jump]').forEach((b) => {
            b.classList.toggle('on', b.getAttribute('data-guide-jump') === id);
          });
        }
      }
      return;
    }
    if (t.hasAttribute('data-open-modal')) {
      openModal(t.getAttribute('data-open-modal'));
      return;
    }
    if (t.hasAttribute('data-cap-action')) {
      if (t.getAttribute('data-cap-action') === 'reset-token') doResetToken();
      return;
    }
    if (t.hasAttribute('data-copy-key')) {
      const key = t.getAttribute('data-copy-key');
      const text = copyStore[key] || '';
      if (!text) { showToast('暂无可复制内容'); return; }
      writeClipboard(
        text,
        () => showToast(t.getAttribute('data-copy-msg') || '已复制'),
        () => showToast('复制失败，请手动选择文本复制'),
      );
      return;
    }
    if (t.hasAttribute('data-tab')) {
      viewState.tab = t.getAttribute('data-tab');
      viewState.page = 1;
      rerender();
      return;
    }
    if (t.hasAttribute('data-filter')) {
      e.preventDefault();
      const field = t.getAttribute('data-filter');
      const val = t.getAttribute('data-value');
      if (!viewState.sel[field]) viewState.sel[field] = {};
      viewState.sel[field][val] = !viewState.sel[field][val];
      viewState.page = 1;
      rerender();
      return;
    }
    if (t.hasAttribute('data-reset')) {
      viewState.sel = { category: {}, level: {}, client: {}, status: {} };
      viewState.q = '';
      viewState.page = 1;
      rerender();
      return;
    }
    if (t.hasAttribute('data-page')) {
      if (t.disabled) return;
      viewState.page = Number(t.getAttribute('data-page'));
      rerender();
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (err) { window.scrollTo(0, 0); }
      return;
    }
    if (t.hasAttribute('data-client')) {
      viewState.detailClient = t.getAttribute('data-client');
      rerender();
    }
  };

  const onInput = (e) => {
    if (e.target && e.target.id === 'capSearch') {
      viewState.q = e.target.value;
      viewState.page = 1;
      searchCaret.current = e.target.selectionStart;
      rerender();
    }
  };

  let content = '';
  if (isGuide) {
    content = renderGuidePage({ admin });
  } else if (detailId) {
    if (detail) content = renderDetailPage(detail);
  } else if (listLoaded && !listErr) {
    content = renderListPage();
  }

  const errBox = (msg, withBack) => (
    <div className={withBack ? 'cap-dwrap' : 'v2-body'}>
      {withBack && (
        <a className="cap-back" href="#/cap">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          返回插件广场
        </a>
      )}
      <div className="v2-empty" style={{ marginTop: withBack ? 8 : 0 }}>{msg}</div>
    </div>
  );

  return (
    <div className="cap-main" ref={rootRef} onClick={onClick} onInput={onInput}>
      {content
        ? <div dangerouslySetInnerHTML={{ __html: content }} />
        : (detailId && !isGuide)
          ? (detailErr
            ? errBox(detailErr, true)
            : (detailLoading || listLoaded ? errBox('正在加载能力详情…', true) : null))
          : (!listLoaded
            ? errBox('正在加载插件广场…', false)
            : errBox(listErr || '插件广场暂不可用', false))}

      {modal && (
        <div className="cap-mask" onMouseDown={(e) => { if (e.target === e.currentTarget) setModal(''); }}>
          <div className="cap-modal" role="dialog" aria-modal="true" aria-label={modalTitleOf(modal)}>
            <div className="cap-modal-head">
              <h3>{modalTitleOf(modal)}</h3>
              <button type="button" className="cap-modal-close" aria-label="关闭" onClick={() => setModal('')}>✕</button>
            </div>
            <div className="cap-modal-body" dangerouslySetInnerHTML={{ __html: modalHtml(modal) }} />
          </div>
        </div>
      )}
    </div>
  );
}
