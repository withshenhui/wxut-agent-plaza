// 行业资讯日期标签纯逻辑测试（node --test）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newsDateSuffix } from './newsDate.js';

test('有发布日期 → 直接显示发布日期', () => {
  assert.equal(newsDateSuffix({ publishDate: '2026-12-03', date: '2026-12-03', dateKind: 'publish' }),
    ' · 2026-12-03');
});

test('只有收录日期 → 明确标注收录，不冒充发布日期', () => {
  assert.equal(newsDateSuffix({ publishDate: null, date: '2026-12-07', dateKind: 'fetched' }),
    ' · 2026-12-07 收录');
});

test('旧后端载荷（无 date/dateKind）仍按发布日期显示，滚动上线期不空白', () => {
  assert.equal(newsDateSuffix({ publishDate: '2026-12-01' }), ' · 2026-12-01');
});

test('发布日期与收录日期都有时以发布日期为准', () => {
  assert.equal(newsDateSuffix({ publishDate: '2026-12-01', date: '2026-12-07', dateKind: 'publish' }),
    ' · 2026-12-01');
});

test('两者都缺 → 空后缀，不显示假日期', () => {
  assert.equal(newsDateSuffix({ publishDate: null, date: null, dateKind: null }), '');
  assert.equal(newsDateSuffix({}), '');
});

test('空值安全', () => {
  assert.equal(newsDateSuffix(null), '');
  assert.equal(newsDateSuffix(undefined), '');
});