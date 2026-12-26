// 前台功能注册表纯逻辑测试（node --test，无打包器依赖）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEATURE_DEFAULTS, resolveFeatures, renderNavs, featureByKey, needOf } from './featureConfig.js';

const cfg = JSON.parse(JSON.stringify(FEATURE_DEFAULTS));

test('默认：无配置解析出内置 nav（游客 7 项，无 xixibuddy；cap 对游客隐藏）', () => {
  const r = resolveFeatures(null);
  const nav = renderNavs(r, { user: null, perms: [] });
  const keys = nav.map((n) => n.key);
  assert.deepEqual(keys, ['plaza', 'teacher', 'insight', 'dev', 'models', 'kb', 'dataset']); // 游客不含仅管理员可见的能力广场
  assert.ok(!keys.includes('xixibuddy'));
  // xixibuddy 仍在注册表中，但 navHidden（R1）
  const x = featureByKey(r, 'xixibuddy');
  assert.ok(x && x.navHidden === true);
});

test('游客全显 perm 项（点进去才拦）', () => {
  const r = resolveFeatures(cfg);
  const nav = renderNavs(r, { user: null, perms: [] });
  assert.ok(nav.map((n) => n.key).includes('teacher'));
});

test('登录用户无权限 → 隐藏 perm 项', () => {
  const r = resolveFeatures(cfg);
  const nav = renderNavs(r, { user: { id: 1 }, perms: ['plaza.view'] });
  assert.ok(!nav.map((n) => n.key).includes('teacher'));
});

test('整体停用 → 不出现在导航', () => {
  const c = JSON.parse(JSON.stringify(cfg));
  c.features.find((f) => f.key === 'models').enabled = false;
  const r = resolveFeatures(c);
  assert.ok(!renderNavs(r, { user: null, perms: [] }).map((n) => n.key).includes('models'));
});

test('needOf：dev=perm/dev.entry，kb=login，models=guest', () => {
  const r = resolveFeatures(cfg);
  assert.deepEqual(needOf(featureByKey(r, 'dev')), { gate: 'perm', permKey: 'dev.entry' });
  assert.deepEqual(needOf(featureByKey(r, 'kb')), { gate: 'perm', permKey: 'kb.use' });
  assert.deepEqual(needOf(featureByKey(r, 'models')), { gate: 'guest', permKey: null });
});

test('kb 入口权限：anyPerms 任一权限点即可显示与进入', () => {
  const r = resolveFeatures(cfg);
  assert.ok(renderNavs(r, { user: { id: 1 }, perms: ['kb.manage'] }).some((n) => n.key === 'kb'));
  assert.ok(!renderNavs(r, { user: { id: 1 }, perms: ['plaza.view'] }).some((n) => n.key === 'kb'));
});

test('开发平台权限不可见：无 dev.entry 隐藏，开通后显示', () => {
  const r = resolveFeatures(cfg);
  assert.ok(!renderNavs(r, { user: { id: 1 }, perms: ['plaza.view'] }).some((n) => n.key === 'dev'));
  assert.ok(renderNavs(r, { user: { id: 1 }, perms: ['dev.entry'] }).some((n) => n.key === 'dev'));
});

test('配置坏 → 回退内置默认', () => {
  const r = resolveFeatures({ version: 1, nav: [], features: [] });
  assert.ok(renderNavs(r, { user: null, perms: [] }).some((n) => n.key === 'insight'));
});


test('数据洞察仅授权账号可见：无 insight.access 隐藏，授权后显示', () => {
  const r = resolveFeatures(cfg);
  assert.ok(!renderNavs(r, { user: { id: 1 }, perms: ['plaza.view', 'chat.college'] }).some((n) => n.key === 'insight'));
  assert.ok(renderNavs(r, { user: { id: 1 }, perms: ['insight.access'] }).some((n) => n.key === 'insight'));
});

test('洞察子权限不再随普通角色默认放开', () => {
  const ins = featureByKey(resolveFeatures(cfg), 'insight');
  assert.equal(ins.permKey, 'insight.access');
  assert.equal(ins.defaults.user, false);
  assert.equal(ins.defaults.college_admin, false);
  assert.equal(ins.defaults.leader, true);
  for (const k of ['funding', 'safety', 'academic', 'mental', 'employment', 'export']) {
    const ch = ins.children.find((c) => c.key === k);
    assert.equal(ch.defaults.user, false);
    assert.equal(ch.defaults.college_admin, false);
    assert.equal(ch.defaults.leader, true);
  }
});

test('能力广场仅管理员可见：游客 / 普通用户 / 学院管理员 / 校领导均隐藏，即使带 cap.access', () => {
  const r = resolveFeatures(cfg);
  assert.ok(!renderNavs(r, { user: null, perms: ['cap.access'] }).some((n) => n.key === 'cap'));
  for (const role of ['user', 'college_admin', 'leader']) {
    assert.ok(!renderNavs(r, { user: { id: 1, role }, perms: ['cap.access', 'plaza.view'] }).some((n) => n.key === 'cap'));
  }
  const adminPerms = ['plaza.view', 'cap.access', 'teacher.form', 'insight.access', 'dev.entry', 'kb.use', 'data.view'];
  const adminNav = renderNavs(r, { user: { id: 2, role: 'admin' }, perms: adminPerms });
  assert.ok(adminNav.some((n) => n.key === 'cap'));
  assert.deepEqual(adminNav.map((n) => n.key), ['plaza', 'teacher', 'insight', 'dev', 'models', 'kb', 'dataset', 'cap']);
  assert.equal(adminNav[adminNav.length - 1].label, '插件广场');
});

test('能力广场功能项：perm=cap.access + roles=[admin] + 默认仅 admin 开通', () => {
  const cap = featureByKey(resolveFeatures(cfg), 'cap');
  assert.equal(cap.gate, 'perm');
  assert.equal(cap.permKey, 'cap.access');
  assert.deepEqual(cap.roles, ['admin']);
  assert.equal(cap.defaults.user, false);
  assert.equal(cap.defaults.college_admin, false);
  assert.equal(cap.defaults.leader, false);
  assert.equal(cap.defaults.admin, true);
  assert.equal(cap.enabled, true);
  assert.equal(cap.route, '/cap');
});

test('管理员被撤销 cap.access 后能力广场隐藏', () => {
  const r = resolveFeatures(cfg);
  assert.ok(!renderNavs(r, { user: { id: 2, role: 'admin' }, perms: ['plaza.view'] }).some((n) => n.key === 'cap'));
});

test('角色白名单不影响无 roles 的既有 perm 项（游客仍全显）', () => {
  const r = resolveFeatures(cfg);
  assert.ok(renderNavs(r, { user: null, perms: [] }).some((n) => n.key === 'teacher'));
  assert.ok(renderNavs(r, { user: { id: 1, role: 'user' }, perms: ['teacher.form'] }).some((n) => n.key === 'teacher'));
});
