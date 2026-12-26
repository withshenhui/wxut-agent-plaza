/**
 * 行业资讯日期标签（首页信息流 / 教师工作台 / 开屏推送三处共用）。
 *
 * 后端 IndustryFeedService 输出三个字段：
 *   publishDate — 源站发布日期，缺失即 null（不拿收录日期冒充）
 *   date        — 排序用的有效日期：发布日期优先，缺失回落本站抓取日期
 *   dateKind    — 'publish' | 'fetched' | null
 *
 * 只有收录日期时明确标注「收录」，让读者知道这是本站拿到它的时间，
 * 而不是源站发布时间。两者都缺则不显示日期，绝不编造。
 */
export function newsDateSuffix(n) {
  if (!n) return '';
  const kind = n.dateKind || (n.publishDate ? 'publish' : null);
  const d = kind === 'fetched' ? n.date : (n.publishDate || n.date);
  if (!d) return '';
  return kind === 'fetched' ? ` · ${d} 收录` : ` · ${d}`;
}