/**
 * 全局 hover / focus 全文提示（V2 统一标准交互）。
 * 任意元素只要被 CSS 截断（text-overflow:ellipsis 横向溢出，或 -webkit-line-clamp 纵向裁切），
 * 鼠标悬停或键盘聚焦时自动浮层展示完整文字；无需逐个页面/组件手动加 title 或 data-tip。
 * 已挂 .v2tip + data-tip 的元素交给其 CSS 浮层，避免重复显示。
 */
let installed = false;
let tipEl = null;
let activeEl = null;
let raf = 0;

function ensureTip() {
  if (tipEl && tipEl.isConnected) return tipEl;
  tipEl = document.createElement('div');
  tipEl.className = 'v2-auto-tip';
  tipEl.setAttribute('role', 'tooltip');
  document.body.appendChild(tipEl);
  return tipEl;
}

function isTruncated(el) {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION' || tag === 'SVG' || tag === 'PATH') return false;
  if (el.closest && el.closest('.v2tip')) return false;
  const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  if (!text) return false;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
  const clamp = cs.getPropertyValue('-webkit-line-clamp');
  if (clamp && clamp !== 'none') {
    return el.scrollHeight > el.clientHeight + 1;
  }
  const ellipsis = cs.textOverflow === 'ellipsis';
  if (ellipsis && (cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.overflow === 'clip')) {
    return el.scrollWidth > el.clientWidth + 1;
  }
  return false;
}

function findTruncated(node) {
  let el = node;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.nodeType === 1) {
      if (el.closest && el.closest('.v2tip')) return null;
      if (isTruncated(el)) return el;
    }
    el = el.parentElement;
  }
  return null;
}

function hide() {
  activeEl = null;
  if (tipEl) tipEl.classList.remove('on');
}

function place(el) {
  const tip = ensureTip();
  const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  if (!text) { hide(); return; }
  tip.textContent = text;
  tip.classList.add('on');
  const r = el.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  const tr = tip.getBoundingClientRect();
  let left = r.left;
  if (left + tr.width > vw - 8) left = vw - 8 - tr.width;
  if (left < 8) left = 8;
  let top = r.bottom + 8;
  if (top + tr.height > vh - 8) {
    const up = r.top - tr.height - 8;
    top = up >= 8 ? up : Math.max(8, vh - 8 - tr.height);
  }
  tip.style.left = Math.round(left) + 'px';
  tip.style.top = Math.round(top) + 'px';
}

function scheduleShow(el) {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    if (activeEl !== el) return;
    if (!el.isConnected) { hide(); return; }
    place(el);
  });
}

function onOver(e) {
  const el = findTruncated(e.target);
  if (!el) { if (activeEl) hide(); return; }
  if (el === activeEl) return;
  activeEl = el;
  scheduleShow(el);
}

function onOut(e) {
  if (!activeEl) return;
  const to = e.relatedTarget;
  if (to && activeEl.contains && activeEl.contains(to)) return;
  const next = findTruncated(to);
  if (next === activeEl) return;
  hide();
}

function onFocusIn(e) {
  const el = findTruncated(e.target);
  if (!el) return;
  activeEl = el;
  scheduleShow(el);
}

export function installGlobalHoverTip() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('mouseover', onOver, true);
  document.addEventListener('mouseout', onOut, true);
  document.addEventListener('focusin', onFocusIn, true);
  document.addEventListener('focusout', hide, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide, true);
  window.addEventListener('blur', hide);
}
