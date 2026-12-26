import React from 'react';
import { newsDateSuffix } from './newsDate.js';

const DOMAIN_NAMES = { zhizao: '智能制造', jiqiren: '机器人', wulian: '物联网', jicheng: '集成电路', qiche: '汽车', xinxi: '信息技术', caijing: '财经', wenlv: '文旅', gaoxiao: '高等教育与产教融合' };

/** 行业资讯卡片（对话气泡下方，仿就业岗位卡范式） */
export function IndustryNewsCards({ news }) {
  return (
    <div className="ind-news">
      <div className="ind-news-hint">以下为库内相关行业公开资讯（按时间倒序，最新在前），点击标题或「原文」查看来源：</div>
      {(news || []).map((n, i) => (
        <div className="ind-item" key={n.id != null ? n.id : i}>
          <div className="ind-n">[{n.n != null ? n.n : i + 1}]</div>
          <div className="ind-body">
            <a className="ind-t" href={n.url} target="_blank" rel="noreferrer">{n.title}</a>
            {n.summary ? <div className="ind-s">{n.summary}</div> : null}
            <div className="ind-meta">
              <span className="v2-tag blue">{n.domainName || DOMAIN_NAMES[n.domain] || n.domain}</span>
              <span className="ind-src">{n.sourceName || '公开行业渠道'}{newsDateSuffix(n)}</span>
              <a className="ind-link" href={n.url} target="_blank" rel="noreferrer">原文</a>
            </div>
          </div>
        </div>
      ))}
      <div className="ind-foot">资讯来自公开行业渠道，仅供参考，以原文为准。</div>
    </div>
  );
}