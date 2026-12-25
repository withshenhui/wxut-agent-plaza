import React from 'react';
import { CTX_TEXT } from './ctxLimit.js';

/**
 * 对话长度提示的"页面内"组件（一期不用弹窗）——桌面 ChatPage 与移动 MobileChatPage 共用。
 * 仅做纯展示，全部内联样式（不新增/改动全局样式表，避免影响其它页面）。
 */

const NEW_CHAT_BTN = {
  flex: '0 0 auto', marginLeft: 10, border: '1px solid #E9B44C', background: '#fff',
  color: '#8A5B00', fontSize: 12, padding: '3px 10px', borderRadius: 12, cursor: 'pointer',
  fontFamily: 'inherit', whiteSpace: 'nowrap',
};

/** ≥70%：对话区顶部浅色细条（不打断阅读，可继续聊）。 */
export function CtxTopBar({ pct }) {
  return (
    <div style={{
      flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 6,
      padding: '6px 12px', background: '#EFF4FF', borderBottom: '1px solid #DDE7FB',
      color: '#3F5BA9', fontSize: 11.5, lineHeight: 1.5,
    }}>
      <span aria-hidden="true">ⓘ</span>
      <span>{CTX_TEXT.topBar(pct)}</span>
    </div>
  );
}

/** ≥85%：输入区上方黄条 + 「新建对话」。 */
export function CtxNearBar({ onNewChat }) {
  return (
    <div style={{
      flex: '0 0 auto', display: 'flex', alignItems: 'center',
      margin: '0 0 8px', padding: '7px 11px', background: '#FFF7E6',
      border: '1px solid #FFDFA6', borderRadius: 10, color: '#8A5B00', fontSize: 12, lineHeight: 1.5,
    }}>
      <span style={{ flex: 1, minWidth: 0 }}>{CTX_TEXT.nearBar}</span>
      <button type="button" style={NEW_CHAT_BTN} onClick={onNewChat}>{CTX_TEXT.newChat}</button>
    </div>
  );
}

/** 发送前被拦下：输入区下方提示卡（内容不丢，可精简再发或新建对话）。 */
export function CtxBlockCard({ onNewChat }) {
  return (
    <div role="status" style={{
      margin: '8px 0 0', padding: '10px 12px', background: '#FFF7E6',
      border: '1px solid #FFDFA6', borderRadius: 10, color: '#8A5B00', fontSize: 12, lineHeight: 1.7,
    }}>
      <div>{CTX_TEXT.overflow}</div>
      <div style={{ marginTop: 6 }}>
        <button type="button" style={{ ...NEW_CHAT_BTN, marginLeft: 0 }} onClick={onNewChat}>{CTX_TEXT.newChat}</button>
      </div>
    </div>
  );
}

/**
 * 兜底：仍收到服务端"内容过长"事件时，在助手气泡内渲染的友好提示卡。
 * 绝不显示任何技术字眼；内容已在输入框/失败的一轮里保留，可直接新建对话继续。
 */
export function CtxErrorCard({ onNewChat }) {
  return (
    <div role="status" style={{
      marginTop: 4, padding: '10px 12px', background: '#FFF7E6',
      border: '1px solid #FFDFA6', borderRadius: 10, color: '#8A5B00', fontSize: 12.5, lineHeight: 1.7,
    }}>
      <div>{CTX_TEXT.overflow}</div>
      {onNewChat && (
        <div style={{ marginTop: 6 }}>
          <button type="button" style={{ ...NEW_CHAT_BTN, marginLeft: 0 }} onClick={onNewChat}>{CTX_TEXT.newChat}</button>
        </div>
      )}
    </div>
  );
}

/** 今日 token 额度徽章条：enabled=false 只显示用量；unlimited 显示"不限"；≥90% 转黄预警。 */
export function QuotaTopBar({ quota }) {
  if (!quota) return null;
  const { enabled, unlimited, limit, used, remaining } = quota;
  const fmt = (n) => Number(n || 0).toLocaleString();
  const pct = unlimited || !limit ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const warn = enabled && !unlimited && pct >= 90;
  const text = unlimited
    ? `今日已用 ${fmt(used)} tokens · 额度不限`
    : enabled
      ? `今日额度 剩 ${fmt(remaining)} / ${fmt(limit)} tokens`
      : `今日已用 ${fmt(used)} tokens`;
  return (
    <div style={{
      flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 6,
      padding: '6px 12px', background: warn ? '#FFF7E6' : '#EFF4FF',
      borderBottom: warn ? '1px solid #FFDFA6' : '1px solid #DDE7FB',
      color: warn ? '#8A5B00' : '#3F5BA9', fontSize: 11.5, lineHeight: 1.5,
    }}>
      <span aria-hidden="true">ⓘ</span>
      <span>{text}</span>
    </div>
  );
}

/** 服务端 quota_exceeded → 气泡内友好提示卡（与 CtxErrorCard 同款样式，不显示任何技术字眼）。 */
export function QuotaErrorCard() {
  return (
    <div role="status" style={{
      marginTop: 4, padding: '10px 12px', background: '#FFF7E6',
      border: '1px solid #FFDFA6', borderRadius: 10, color: '#8A5B00', fontSize: 12.5, lineHeight: 1.7,
    }}>
      <div>今日对话额度已用完，明日 0 点恢复，如需加急请联系管理员。</div>
    </div>
  );
}

export default { CtxTopBar, CtxNearBar, CtxBlockCard, CtxErrorCard, QuotaTopBar, QuotaErrorCard };
