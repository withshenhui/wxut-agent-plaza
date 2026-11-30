/**
 * 对话长度（上下文）估算与提示文案 —— 统一常量，便于以后集中修改。
 *
 * 一期目标：不给用户看报错。对话页按"字符数 × 1.2"近似估算用量，与
 * sys_config 的 llm.ctx_limit（只给前端估算，缺省 32768）对比，按 70% / 85% 分档提示，
 * 发送前预检超限则拦下不发出（不做自动摘要）。
 *
 * 约束：文案中不出现任何技术术语（不出现"token / 上下文长度 / 400"等字样）。
 */

/** 可用长度缺省值：与 sys_config llm.ctx_limit 缺省一致（读不到公开配置时回退此值）。 */
export const CTX_DEFAULT_LIMIT = 32768;

/** 字符 → 估算用量系数（中文近似）。 */
export const CTX_CHAR_FACTOR = 1.2;

/** 留缓冲：实际只用可用长度的 90%，避免贴边触发服务端限制。 */
export const CTX_BUFFER_RATIO = 0.9;

/** 三档阈值：≥70% 提示"内容较多"，≥85% 提示"快接近上限"。 */
export const CTX_WARN_RATIO = 0.7;
export const CTX_NEAR_RATIO = 0.85;

/** 全部提示文案（一期统一出口，改文案只改这里）。 */
export const CTX_TEXT = {
  /** ≥70%：对话区顶部浅色细条 */
  topBar: (pct) => `本次对话内容较多，已用约 ${pct}% 可用长度；可继续，也可新建对话后继续。`,
  /** ≥85%：输入区上方黄条 */
  nearBar: '快接近单次处理上限，建议新建对话继续。',
  /** 发送前被拦下 / 气泡内兜底提示卡 */
  overflow: '这条消息超出单次可处理长度。可以：① 精简再发 ② 新建对话。你的内容不会丢。',
  /** 按钮 */
  newChat: '新建对话',
};

/** 单段文本的估算用量。 */
export function estimateTokens(text) {
  return Math.round(String(text == null ? '' : text).length * CTX_CHAR_FACTOR);
}

/** 整段对话的估算用量（跳过空内容与"正在思考"的占位气泡）。 */
export function estimateMessages(messages) {
  if (!Array.isArray(messages)) return 0;
  let total = 0;
  for (const m of messages) {
    const text = m && m.content;
    if (!text) continue; // 流式占位/空消息不占用量
    total += estimateTokens(text);
  }
  return total;
}

/** 由"已估算用量 / 可用长度"得出三档级别：ok | warn（≥70%）| near（≥85%）。 */
export function ctxLevelOf(estTokens, limit) {
  const usable = Math.floor((limit > 0 ? limit : CTX_DEFAULT_LIMIT) * CTX_BUFFER_RATIO);
  const ratio = usable > 0 ? estTokens / usable : 0;
  if (ratio >= CTX_NEAR_RATIO) return { level: 'near', ratio, usable };
  if (ratio >= CTX_WARN_RATIO) return { level: 'warn', ratio, usable };
  return { level: 'ok', ratio, usable };
}

/** 发送前预检：本轮 + 历史 是否超过可用长度（超了就不发）。 */
export function willOverflow(historyTokens, roundText, limit) {
  const usable = Math.floor((limit > 0 ? limit : CTX_DEFAULT_LIMIT) * CTX_BUFFER_RATIO);
  return historyTokens + estimateTokens(roundText) > usable;
}
