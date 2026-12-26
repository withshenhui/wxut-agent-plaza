/* 插件广场 · 操作指南（独立文档页 #/cap/guide）
   GitBook 风格：左侧固定目录（data-guide-jump 由 V2Capability 处理滚动）+ 右侧正文；
   截图全部为官方文档截图或 XixiBuddy 真实界面截图；配置块自动填入当前登录管理员的个人接入令牌。 */
import {
  icon, esc, mcpConfigJson, copyStore, getCaps, TOKEN_RAW, TOKEN_MASKED, BOUND_USER,
  DATA_SCOPE, SCOPE_LABEL, COLLEGE_NAME,
} from './capView';

const MCP_BASE = 'https://aicenter.wxut.edu.cn/mcp/';
const PUBLIC_FALLBACK = [
  { id: 'campus-news', name: '校园新闻资讯', pkg: '@wxut/xixibuddy-public-campus-news' },
  { id: 'campus-procurement', name: '招标采购公开', pkg: '@wxut/xixibuddy-public-campus-procurement' },
  { id: 'library-catalog', name: '图书馆书目检索', pkg: '@wxut/xixibuddy-public-library-catalog' },
  { id: 'campus-activities', name: '第二课堂活动', pkg: '@wxut/xixibuddy-public-campus-activities' },
  { id: 'research-outputs', name: '科研公开成果', pkg: '@wxut/xixibuddy-public-research-outputs' },
  { id: 'course-catalog', name: '课程目录与开课计划', pkg: '@wxut/xixibuddy-public-course-catalog' },
  { id: 'campus-facilities', name: '教室与教学楼查询', pkg: '@wxut/xixibuddy-public-campus-facilities' },
  { id: 'campus-timetable', name: '课表查询', pkg: '@wxut/xixibuddy-public-campus-timetable' },
];

/* 校内数据 / 制度 MCP：22 个 XixiBuddy 插件，统一经 aicenter 网关以个人接入令牌鉴权 */
const CAMPUS_MCP = [
  ['campus-all', '校园数据工具·合体版', '按账号数据范围（学院 / 全校 / 制度）'],
  ['school-data', '校园数据·全校版', '全校范围（学院账号自动收紧本学院）'],
  ['college-wenlv', '校园数据·文旅学院', '仅文旅学院账号'],
  ['college-guanli', '校园数据·管理学院', '仅管理学院账号'],
  ['college-wulian', '校园数据·物联网工程学院', '仅物联网工程学院账号'],
  ['college-sheji', '校园数据·设计艺术学院', '仅设计艺术学院账号'],
  ['college-kongzhi', '校园数据·控制工程学院', '仅控制工程学院账号'],
  ['college-qiche', '校园数据·汽车与交通工程学院', '仅汽车与交通工程学院账号'],
  ['college-jicheng', '校园数据·集成电路学院', '仅集成电路学院账号'],
  ['college-jixie', '校园数据·机械工程学院', '仅机械工程学院账号'],
  ['college-guojiao', '校园数据·国际教育学院', '仅国际教育学院账号'],
  ['college-caijing', '校园数据·财经学院', '仅财经学院账号'],
  ['policy-renshi', '校园制度·人事管理', '所有登录账号'],
  ['policy-dangjian', '校园制度·党建与思政', '所有登录账号'],
  ['policy-jiaoxue', '校园制度·教育教学管理', '所有登录账号'],
  ['policy-keji', '校园制度·科技研发', '所有登录账号'],
  ['policy-caiwu', '校园制度·财务与资产管理', '所有登录账号'],
  ['policy-shehuifuwu', '校园制度·社会服务', '所有登录账号'],
  ['policy-fuwubaozhang', '校园制度·服务保障', '所有登录账号'],
  ['policy-minzhu', '校园制度·民主监督', '所有登录账号'],
  ['policy-xinxi', '校园制度·信息中心最新制度', '所有登录账号'],
  ['policy-jianjie', '校园制度·学校简介', '所有登录账号'],
];

const NAV = [
  {
    grp: '入门',
    items: [
      ['capg-01', '01', '快速开始'],
      ['capg-02', '02', 'WorkBuddy 桌面版'],
      ['capg-03', '03', 'WorkBuddy Code / CodeBuddy'],
      ['capg-04', '04', 'DSH / XixiBuddy'],
    ],
  },
  {
    grp: '更多客户端',
    items: [
      ['capg-05', '05', 'Qoder'],
      ['capg-06', '06', '通义灵码'],
      ['capg-07', '07', 'TRAE'],
      ['capg-08', '08', '文心快码'],
      ['capg-09', '09', 'Cherry Studio'],
      ['capg-10', '10', 'Skills 技能包'],
    ],
  },
  {
    grp: '排障与安全',
    items: [
      ['capg-11', '11', '常见问题与排障'],
      ['capg-12', '12', '安全与数据边界'],
    ],
  },
];

/* 生成带类型字段的配置（type 插入到 url 之前，保持 JSON 合法与缩进一致） */
function cfg(id, type) {
  const raw = mcpConfigJson(id, MCP_BASE + id);
  if (!type) return raw;
  return raw.replace('"' + id + '": {', '"' + id + '": {\n      "type": "' + type + '",');
}

function codeBlock(key, label, code, msg) {
  copyStore[key] = code;
  return '<div class="capg-code">' +
    '<div class="capg-code-head"><span>' + esc(label) + '</span>' +
      '<button type="button" class="capg-copy" data-copy-key="' + esc(key) + '" data-copy-msg="' + esc(msg || '已复制配置') + '">' +
        icon('copy', 13) + '复制配置' +
      '</button>' +
    '</div>' +
    '<pre class="cap-code">' + esc(code) + '</pre>' +
  '</div>';
}

/* 菜单路径：设置 › MCP › 我的服务 */
function pth() {
  const items = Array.prototype.slice.call(arguments);
  return '<span class="capg-path">' + items.map((x) => '<b>' + esc(x) + '</b>').join('<i>›</i>') + '</span>';
}

function steps(items) {
  return '<ol class="capg-steps">' + items.map((x) => '<li>' + x + '</li>').join('') + '</ol>';
}

function tip(kind, title, html) {
  return '<div class="capg-tip ' + kind + '">' + icon(kind === 'warn' ? 'info' : 'shield', 16) +
    '<div><b>' + esc(title) + '</b>' + html + '</div></div>';
}

/* 图片固有尺寸：写入 width/height 预留宽高比，避免懒加载时页面高度跳变导致目录锚点偏移 */
const FIG_SIZE = {
  'cap-wb-plugins-mcp.webp': [1200, 738],
  'cap-wb-mcpjson.webp': [760, 830],
  'cap-wb-connector.webp': [1080, 719],
  'cap-wb-ide-mcp.webp': [1200, 305],
  'cap-dsh-market.webp': [1500, 936],
  'cap-dsh-installed.webp': [1500, 936],
  'cap-trae-manual.webp': [1000, 715],
  'cap-cherry-list.webp': [900, 562],
  'cap-cherry-add.webp': [900, 562],
};

function fig(src, alt, caption, cls) {
  const sz = FIG_SIZE[src] || [];
  return '<figure class="capg-fig' + (cls ? ' ' + cls : '') + '">' +
    '<img src="./guide-assets/' + esc(src) + '" alt="' + esc(alt) + '"' +
      (sz.length ? ' width="' + sz[0] + '" height="' + sz[1] + '"' : '') +
      ' loading="lazy" decoding="async">' +
    '<figcaption>' + caption + '</figcaption>' +
  '</figure>';
}

function sec(id, no, title, body) {
  return '<section class="capg-sec" id="' + id + '">' +
    '<h2><span class="no">' + no + '</span>' + esc(title) + '</h2>' + body +
  '</section>';
}

function faq(q, a) {
  return '<details class="capg-faq"><summary>' + esc(q) + '</summary><div class="capg-faq-body">' + a + '</div></details>';
}

/* 当前可用的公开 MCP（管理员优先使用线上目录，教师/失败时回退内置清单） */
function publicList(admin) {
  const live = admin ? getCaps().filter((c) => c && c.kind === 'mcp' && c.level === 'public' && c.status !== 'building' && c.endpoint) : [];
  if (!live.length) return PUBLIC_FALLBACK.map((x) => ({ id: x.id, name: x.name, endpoint: MCP_BASE + x.id, pkg: x.pkg }));
  return live.map((c) => ({
    id: c.id,
    name: c.name || c.id,
    endpoint: c.endpoint,
    pkg: (c.xixiPlugin && c.xixiPlugin.packageName) || ((PUBLIC_FALLBACK.find((x) => x.id === c.id) || {}).pkg || ''),
  }));
}

function scopeText() {
  if (SCOPE_LABEL) return SCOPE_LABEL;
  if (DATA_SCOPE === 'all') return '全校数据范围';
  if (DATA_SCOPE === 'college') return '本学院数据范围' + (COLLEGE_NAME ? '（' + COLLEGE_NAME + '）' : '');
  if (DATA_SCOPE === 'none') return '仅公开能力（无学籍数据范围）';
  return '按账号角色与学院自动判定';
}

function heroHtml(admin) {
  const tokenTxt = TOKEN_MASKED || (TOKEN_RAW ? '已配置' : '正在加载…');
  const tokenSub = TOKEN_RAW
    ? '绑定账号：' + esc(BOUND_USER || '当前登录账号') + ' · 下方公开 MCP 配置已自动填入此令牌'
    : (TOKEN_MASKED
      ? '绑定账号：' + esc(BOUND_USER || '当前登录账号') + ' · 重新登录或刷新页面可获取完整令牌'
      : '未能获取令牌：请刷新重试，或到任一 MCP 详情页「接入方式」直接复制配置');
  const back = admin
    ? '<div class="capg-hdrow"><a class="cap-back" href="#/cap">' + icon('back') + '返回插件广场</a></div>'
    : '';
  return back +
    '<header class="capg-hero">' +
      '<div class="capg-hero-main">' +
        '<div class="capg-eyebrow">MCP 接入指南</div>' +
        '<h1>在 WorkBuddy、DSH、Qoder 等客户端接入学校官方能力</h1>' +
        '<p class="capg-lead">登录后系统已为当前账号自动生成<b>个人接入令牌</b>，并直接写入公开 MCP 的配置。按下面各平台步骤复制粘贴，即可调用学校官方发布的 MCP 工具；校内数据与制度 MCP 共用同一令牌，由网关按你的<b>学院与数据范围</b>自动隔离。</p>' +
        '<div class="capg-chips">' +
          '<span class="capg-chip">' + icon('check', 13) + '8 款常用客户端</span>' +
          '<span class="capg-chip">' + icon('lock', 13) + '令牌已自动填入</span>' +
          '<span class="capg-chip">' + icon('shield', 13) + '只读 · 60 次/分</span>' +
        '</div>' +
      '</div>' +
      '<div class="capg-hero-side">' +
        '<div class="capg-token-card">' +
          '<div class="k">' + icon('lock', 14) + '我的个人接入令牌</div>' +
          '<div class="v">' + esc(tokenTxt) + '</div>' +
          '<div class="s">' + tokenSub + '</div>' +
          '<div class="s">数据范围：<b>' + esc(scopeText()) + '</b></div>' +
          '<div class="capg-token-actions">' +
            '<button type="button" class="v2-btn ghost" data-open-modal="myaccess">查看我的接入</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</header>';
}

function navHtml(admin) {
  const groups = NAV.map((g) => (
    '<div class="capg-nav-grp">' + esc(g.grp) + '</div>' +
    '<div class="capg-nav-group">' +
      g.items.map((it, i) => (
        '<button type="button" class="capg-nav-item' + (g.grp === '入门' && i === 0 ? ' on' : '') + '" data-guide-jump="' + it[0] + '">' +
          '<span class="n">' + it[1] + '</span>' + esc(it[2]) +
        '</button>'
      )).join('') +
    '</div>'
  )).join('');
  const back = admin ? '<div class="capg-side-foot"><a href="#/cap">' + icon('back', 13) + '返回插件广场</a></div>' : '';
  return '<aside class="capg-side" aria-label="操作指南目录">' + groups + back + '</aside>';
}

export function renderGuidePage({ admin = true } = {}) {
  const list = publicList(admin);
  const nameCell = (id, name) => admin
    ? '<a href="#/cap/' + esc(id) + '">' + esc(name) + '</a>'
    : esc(name);
  const rows = list.map((c) => (
    '<tr>' +
      '<td>' + nameCell(c.id, c.name) + '</td>' +
      '<td><code>' + esc(c.id) + '</code></td>' +
      '<td><code>' + esc(c.endpoint) + '</code></td>' +
    '</tr>'
  )).join('');
  const pluginRows = list.map((c) => (
    '<tr>' +
      '<td>' + nameCell(c.id, c.name) + '</td>' +
      '<td><code>' + esc(c.pkg || ('@wxut/xixibuddy-public-' + c.id)) + '</code></td>' +
      '<td>' + (admin ? '<a href="#/cap/' + esc(c.id) + '">查看详情</a>' : '—') + '</td>' +
    '</tr>'
  )).join('');
  const campusRows = CAMPUS_MCP.map(([id, name, scope]) => (
    '<tr>' +
      '<td>' + nameCell(id, name) + '</td>' +
      '<td><code>@wxut/xixibuddy-' + esc(id) + '</code></td>' +
      '<td><code>' + esc(MCP_BASE + 'xixi-' + id) + '</code></td>' +
      '<td>' + esc(scope) + '</td>' +
    '</tr>'
  )).join('');

  const sec01 = sec('capg-01', '01', '快速开始',
    '<p>公开 MCP 与校内数据 / 制度 MCP 共用同一个<b>个人接入令牌</b>，一次复制、多处粘贴即可。三步完成接入：</p>' +
    steps([
      '<b>确认令牌与数据范围</b>：登录后系统自动为当前账号生成个人接入令牌；右上角「我的接入」可查看令牌状态与<b>数据范围</b>（本学院 / 全校 / 仅公开能力）。',
      '<b>复制配置或安装插件</b>：公开 MCP 可直接复制下方各平台配置块（已自动填入令牌）；校内数据 / 制度 MCP 见「04 DSH / XixiBuddy」章节的清单，也可用同一令牌按 <code>https://aicenter.wxut.edu.cn/mcp/&lt;id&gt;</code> 手动配置到任意客户端。',
      '<b>保存并提问</b>：确认服务状态为已连接，新建会话后用自然语言提问，例如“最近学校有什么新闻？”“机械工程学院有多少学生？”（学院账号仅可查询本学院数据）。',
    ]) +
    tip('info', '关于个人接入令牌',
      '令牌与统一身份认证账号绑定，有效期 180 天，可在右上角「我的接入」查看或重置。令牌不固化学院与角色：网关每次按账号最新的学院与数据范围校验，账号调整后自动生效。重置后旧令牌立即失效，需要把各客户端配置替换为新令牌（DSH / XixiBuddy 插件会自动同步）。配置只保存在你本机客户端，请勿提交到 Git 仓库或分享给他人。') +
    '<h3>公开 MCP 清单</h3>' +
    '<p>服务地址统一为 <code>https://aicenter.wxut.edu.cn/mcp/&lt;id&gt;</code>，在客户端配置中 <code>mcpServers</code> 的键名（如 <code>campus-news</code>）可自定义，下面统一使用能力 id 便于对照。公开 MCP 面向所有已登录账号开放。</p>' +
    '<div class="capg-tbl-wrap"><table class="capg-tbl">' +
      '<thead><tr><th>能力</th><th>配置 id</th><th>服务地址（Streamable HTTP）</th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
    '</table></div>' +
    '<h3>通用配置示例（campus-news）</h3>' +
    codeBlock('capg-generic', '通用 JSON · campus-news', cfg('campus-news'), '已复制 campus-news 配置') +
    '<p>把 <code>campus-news</code> 换成表中任一 id 即可。若客户端已有其他 MCP 服务器，只需复制 <code>"campus-news": { … }</code> 这一段合并进现有 <code>mcpServers</code> 对象，<b>不要整文件覆盖</b>。</p>'
  );

  const sec02 = sec('capg-02', '02', 'WorkBuddy 桌面版',
    '<p>WorkBuddy 桌面版提供两种入口：<b>MCP 配置</b>（<code>mcp.json</code>，推荐）和<b>连接器</b>，任选其一即可。</p>' +
    '<h3>方式一：MCP 配置（推荐）</h3>' +
    steps([
      '打开侧边栏 ' + pth('插件') + '，点右上角 ' + pth('MCP 服务器') + ' → ' + pth('配置 MCP') + '。',
      '编辑器打开的即用户级 <code>~/.workbuddy/mcp.json</code>（Windows：<code>C:\\Users\\&lt;用户名&gt;\\.workbuddy\\mcp.json</code>）。只需要当前项目生效时，改在 <code>&lt;项目目录&gt;/.workbuddy/mcp.json</code> 中配置。',
      '把下方 JSON 粘贴到编辑器中保存。已有其他 MCP 服务器时，把新的服务器条目合并进现有 <code>mcpServers</code> 对象。',
      '回到对话新建会话，直接提问“最近学校有什么新闻？”即可触发工具调用。',
    ]) +
    fig('cap-wb-plugins-mcp.webp', 'WorkBuddy 侧边栏「插件」→ 右上角「MCP 服务器」→「配置 MCP」',
      'WorkBuddy 桌面：「插件」→ 右上角「MCP 服务器」→「配置 MCP」（图源：WorkBuddy 官方文档）') +
    fig('cap-wb-mcpjson.webp', 'WorkBuddy mcp.json 配置编辑器',
      '打开 <code>mcp.json</code> 编辑器后粘贴配置并保存（图源：WorkBuddy 官方文档）', 'narrow') +
    codeBlock('capg-workbuddy', 'WorkBuddy · mcp.json', cfg('campus-news', 'streamableHttp'), '已复制 WorkBuddy 配置') +
    tip('info', '保存后如何看是否成功',
      '服务器列表会显示连接状态：绿色为已连接、红色为连接错误。如果当前版本提示不支持 <code>type</code> 字段，可删掉 <code>"type": "streamableHttp"</code> 这一行，仅保留 <code>url</code> 与 <code>headers</code>。') +
    '<h3>方式二：通过「连接器」添加（可选）</h3>' +
    steps([
      '在左侧边栏点击 ' + pth('专家·技能·连接器') + '，切换到 ' + pth('连接器') + ' 页签，进入连接器管理页面。',
      '点击右上角 ' + pth('自定义连接器') + '，按 MCP 配置方式填入服务地址与请求头（<code>Authorization: Bearer &lt;你的令牌&gt;</code>），保存并启用。',
    ]) +
    fig('cap-wb-connector.webp', 'WorkBuddy 左侧边栏「专家·技能·连接器」中的连接器管理页面',
      'WorkBuddy 连接器管理页面：自定义连接器同样以 MCP 方式接入（图源：WorkBuddy 官方文档）') +
    tip('warn', '两种入口二选一',
      '「连接器」与「MCP 配置」不要重复添加同一个服务，否则对话中会出现两份同名工具。')
  );

  const sec03 = sec('capg-03', '03', 'WorkBuddy Code / CodeBuddy',
    '<p>WorkBuddy Code IDE 5.0+ 与 CodeBuddy 系客户端通过 <code>mcp.json</code> 管理 MCP。WorkBuddy Code IDE 的用户级配置文件是 <code>~/.codebuddy/mcp.json</code>。</p>' +
    '<h3>WorkBuddy Code IDE</h3>' +
    steps([
      '在对话面板右上角点击齿轮（提示「WorkBuddy Code 设置」）→ 选择 ' + pth('MCP') + ' 页 → ' + pth('我的 MCP') + '；也可以点击输入框左下角 ' + pth('+') + ' → ' + pth('MCP') + ' → ' + pth('配置 MCP') + '。',
      '把下方 JSON 粘贴到编辑器中保存（此入口打开的就是用户级 <code>~/.codebuddy/mcp.json</code>，Windows 为 <code>%USERPROFILE%\\.codebuddy\\mcp.json</code>）。',
      '在「我的 MCP」查看连接状态（已连接 / 连接中 / 需要认证 / 未连接 / 连接失败 / 已禁用）；失败或异常时点「重新连接」。',
    ]) +
    fig('cap-wb-ide-mcp.webp', 'WorkBuddy Code IDE 聊天设置「MCP」页的「我的 MCP」',
      'WorkBuddy Code IDE：对话面板右上角齿轮 →「MCP」页 →「我的 MCP」（图源：WorkBuddy 官方文档）') +
    codeBlock('capg-wbcode', 'WorkBuddy Code IDE · mcp.json', cfg('campus-news', 'streamableHttp'), '已复制 WorkBuddy Code 配置') +
    '<h3>CodeBuddy IDE / CLI 配置文件</h3>' +
    '<p>同一台电脑存在多个作用域时，同名服务器按 <code>local &gt; project &gt; user</code> 的优先级生效：</p>' +
    '<div class="capg-tbl-wrap"><table class="capg-tbl">' +
      '<thead><tr><th>作用域</th><th>路径</th><th>说明</th></tr></thead>' +
      '<tbody>' +
        '<tr><td>用户级（推荐）</td><td><code>~/.codebuddy/.mcp.json</code></td><td>所有项目生效；旧版兼容 <code>~/.codebuddy/mcp.json</code></td></tr>' +
        '<tr><td>项目级</td><td><code>&lt;项目根目录&gt;/.mcp.json</code></td><td>仅当前项目生效，首次使用需在客户端中批准</td></tr>' +
        '<tr><td>本地</td><td><code>~/.codebuddy.json</code> 的 <code>projects/&lt;workspace_path&gt;</code></td><td>仅本机该工作区生效</td></tr>' +
      '</tbody>' +
    '</table></div>' +
    '<p>也可以用 CLI 一条命令添加（CodeBuddy CLI 中 <code>http</code> 与 <code>streamableHttp</code> 等价），添加后可用 <code>codebuddy mcp list</code> / <code>codebuddy mcp get campus-news</code> 检查，会话内输入 <code>/mcp</code> 查看配置与诊断：</p>' +
    codeBlock('capg-codebuddy-cli', 'CodeBuddy CLI', (function () {
      const tk = TOKEN_RAW || '<你的接入令牌>';
      return 'codebuddy mcp add-json --scope user campus-news ' +
        '\'{"type":"http","url":"' + MCP_BASE + 'campus-news","headers":{"Authorization":"Bearer ' + tk + '"}}\'';
    })(), '已复制 CodeBuddy CLI 命令') +
    tip('info', '关于环境变量与项目级审批',
      'CodeBuddy 文档说明 <code>url</code> 与 <code>headers</code> 支持 <code>${VAR}</code> 形式的变量展开（视客户端版本）；为避免版本差异，建议直接粘贴完整值。不要把含真实令牌的 <code>.mcp.json</code> 提交到代码仓库。')
  );

  const sec04 = sec('capg-04', '04', 'DSH / XixiBuddy（推荐：一键安装）',
    '<p>XixiBuddy（DSH）已接入统一插件市场，<b>最省事的方式是在客户端内直接安装插件</b>：安装后自动注册对应能力，Web 端由网关按登录用户注入个人令牌、桌面端安装后自动同步令牌，全程无需手动粘贴 JSON。</p>' +
    steps([
      '打开 XixiBuddy（Web 端或桌面端），使用<b>统一身份认证</b>登录。',
      '点击顶栏 ' + pth('插件') + ' 进入插件面板，在 ' + pth('发现') + ' 标签搜索能力名称（如「校园新闻资讯」「机械工程学院数据」）或插件包名，点击卡片上的 ' + pth('安装') + '。',
      '在 ' + pth('已安装') + ' 视图确认插件已启用；插件可随时卸载或更新，更新即时生效。',
      '新建会话，直接提问即可调用，例如“最近学校有什么新闻？”“我们学院有多少学生？”。',
    ]) +
    fig('cap-dsh-market.webp', 'XixiBuddy 插件面板「发现」标签：按标签浏览，点击安装即装即用',
      'XixiBuddy 插件面板「发现」：按官方 / 校园 / 办公效率等标签浏览，点击「安装」即装即用') +
    fig('cap-dsh-installed.webp', 'XixiBuddy 插件面板「已安装」视图：查看与管理当前启用的插件',
      '插件面板「已安装」：查看与管理当前启用的插件，点击卡片可卸载') +
    '<h3>公开 MCP 对应的 XixiBuddy 插件包</h3>' +
    '<div class="capg-tbl-wrap"><table class="capg-tbl">' +
      '<thead><tr><th>对应能力</th><th>插件包名</th><th>能力详情</th></tr></thead>' +
      '<tbody>' + pluginRows + '</tbody>' +
    '</table></div>' +
    '<h3>校内数据与制度 MCP（22 个，按账号学院与数据范围隔离）</h3>' +
    '<p>以下能力统一经 <code>https://aicenter.wxut.edu.cn/mcp/&lt;id&gt;</code> 提供，使用同一个个人接入令牌（<code>Authorization: Bearer &lt;令牌&gt;</code>）。<b>无需在参数中传学院</b>：网关会根据令牌所属账号强制限定数据范围，越权工具或全校/跨学院参数会被直接拦截并审计。学院账号只能访问本学院数据；全校 / 校领导 / 管理员可按全校范围访问；没有学院归属的账号仅可使用制度政策与公开能力。</p>' +
    '<div class="capg-tbl-wrap"><table class="capg-tbl">' +
      '<thead><tr><th>能力</th><th>XixiBuddy 插件包</th><th>统一入口（Streamable HTTP）</th><th>数据范围</th></tr></thead>' +
      '<tbody>' + campusRows + '</tbody>' +
    '</table></div>' +
    '<h3>校园数据 · 第三方客户端通用配置示例（合体版）</h3>' +
    codeBlock('capg-campus-all', '校园数据合体版 · 通用 JSON', cfg('xixi-campus-all', 'streamableHttp'), '已复制校园数据合体版配置') +
    '<p>把服务 id 换成上表任一的 <code>xixi-*</code> 即可；例如只关心本学院数据，可安装 / 配置 <code>xixi-college-&lt;学院&gt;</code>。完整工具清单可在 XixiBuddy 插件详情或插件广场中查看（仅管理员可见插件广场管理视图）。</p>' +
    tip('info', '个人令牌与数据范围',
      '个人令牌由登录账号自动生成，不是公共密钥；第三方客户端（WorkBuddy / Qoder / TRAE / Cherry Studio 等）直接复制本页配置，把令牌替换为你自己的即可。令牌对应的学院与数据范围以账号实时状态为准，账号归属调整后自动生效，无需重新配置。')
  );

  const sec05 = sec('capg-05', '05', 'Qoder',
    '<p>在 Qoder IDE 的「MCP」设置中添加远程服务。官方说明：对于 Streamable HTTP，使用与 SSE 相同的方式配置 URL，Qoder IDE 会自动识别。</p>' +
    steps([
      '点击右上角用户图标（或按 <code>⌘⇧,</code> / <code>Ctrl Shift ,</code>）打开 ' + pth('Qoder IDE 设置') + '，左侧导航选择 ' + pth('MCP') + ' → ' + pth('我的服务') + '。',
      '点击 ' + pth('+ 添加') + '，在 JSON 编辑器中粘贴下方配置并保存（也可手动填写名称、传输类型、URL）。',
      '服务列表出现链接图标即连接成功；使用前请切换到 <b>智能体</b> 模式。',
    ]) +
    codeBlock('capg-qoder', 'Qoder · 我的服务', cfg('campus-news'), '已复制 Qoder 配置') +
    tip('warn', '关于自定义请求头（headers）',
      'Qoder 官方 MCP 文档未单独列出 <code>headers</code> 字段。若当前版本的 JSON 编辑器不接受 <code>headers</code>，请先升级客户端；仍不支持时，在「我的服务」中查找是否有请求头 / 认证设置，或改用 WorkBuddy、TRAE、Cherry Studio 等支持自定义请求头的客户端。')
  );

  const sec06 = sec('capg-06', '06', '通义灵码',
    '<p>通义灵码（含 Qoder CN IDE）在个人设置的「MCP 服务」中管理远程服务，支持手工添加 SSE 远程地址或通过配置文件添加。</p>' +
    steps([
      '点击右上角头像 → ' + pth('个人设置') + ' → ' + pth('MCP 服务') + '。',
      '点击 ' + pth('+') + ' 添加：可选择 ' + pth('手工添加') + '（填写名称与服务地址）或 ' + pth('配置文件添加') + '（直接粘贴 JSON）；Qoder CN IDE 仅支持配置文件添加。',
      '保存并启用；单个账号最多添加 10 个 MCP 服务。在 <b>智能体</b> 模式（qwen3 模型、已打开项目）下提问。',
    ]) +
    codeBlock('capg-lingma', '通义灵码 · 配置文件', cfg('campus-news'), '已复制通义灵码配置') +
    tip('warn', '关于自定义请求头（headers）',
      '官方手工添加表单只有「名称 + 服务地址」，未提供自定义请求头输入项。若当前版本的手工表单或配置 JSON 不支持 <code>headers</code>，请升级客户端或改用支持 Header 的客户端接入。')
  );

  const sec07 = sec('capg-07', '07', 'TRAE',
    '<p>TRAE 在「设置 &gt; MCP」中管理 MCP Server，可直接粘贴 JSON 手动配置。远程 HTTP 类型只需 <code>url</code>（必填），<code>headers</code> 可选，无需填写 <code>type</code>。</p>' +
    steps([
      '在 IDE 窗口或 Agent 窗口打开 ' + pth('设置', 'MCP') + '。',
      '在「MCP Servers 管理」右上角点击 ' + pth('添加', '手动添加') + '（首次可直接点面板中间的「手动添加」按钮）。',
      '在弹出的「手动配置」窗口粘贴下方 JSON，点击 ' + pth('确认') + '。',
      '项目级配置：在「设置 &gt; MCP」打开「项目级 MCP」开关，配置保存在项目根目录 <code>.trae/mcp.json</code>。',
    ]) +
    fig('cap-trae-manual.webp', 'TRAE MCP 手动配置窗口',
      'TRAE：MCP「手动配置」窗口，填入 JSON 后点击「确认」（图源：TRAE 官方文档）') +
    codeBlock('capg-trae', 'TRAE · 手动添加', cfg('campus-news'), '已复制 TRAE 配置') +
    tip('info', '连接超时怎么调',
      '如果学校网络较慢导致启动超时，可在 <code>headers</code> 中加入 <code>"START_MCP_TIMEOUT_MS": "30000"</code> 或 <code>"RUN_MCP_TIMEOUT_MS": "60000"</code> 调整超时（与 <code>Authorization</code> 并列）。')
  );

  const sec08 = sec('capg-08', '08', '文心快码',
    '<p>文心快码（Comate）通过 Zulu 对话页的「更多 → MCP」进入配置，支持 STDIO / SSE / Streamable HTTP，可手动编辑 <code>mcp.json</code>。</p>' +
    steps([
      '在 Zulu 对话页面标题栏最右侧点击 ' + pth('更多') + ' → 选择 ' + pth('MCP') + '；未配置过会跳转到 MCP 市场。',
      '点击右上角 ' + pth('+ 配置') + ' 打开 <code>mcp.json</code>，粘贴下方配置并保存（已有服务器时合并进 <code>mcpServers</code>）。',
      '配置文件位置：用户级 <code>~/.comate/mcp.json</code>（新版本为 <code>~/.baidu-comate/mcp.json</code>）；项目级 <code>&lt;项目路径&gt;/.comate/mcp.json</code>（文件不超过 5000 行）。',
      '在 ' + pth('已安装') + ' 标签打开开关启用；Zulu 首次调用工具时会请求批准。',
    ]) +
    codeBlock('capg-comate', '文心快码 · mcp.json', cfg('campus-news', 'http'), '已复制文心快码配置') +
    tip('warn', '版本差异提示',
      '不同版本文心快码的配置目录与 <code>type</code> 取值可能不同（<code>http</code> / <code>streamableHttp</code>）。如保存后未被识别，请按客户端当前版本的官方说明调整 <code>type</code>，或删除该字段仅保留 <code>url</code> 与 <code>headers</code>。')
  );

  const sec09 = sec('capg-09', '09', 'Cherry Studio',
    '<p>Cherry Studio 在「设置 → MCP → MCP 服务器」添加远程服务，支持「从 JSON 导入」、手动创建与自定义请求头。</p>' +
    steps([
      '打开 ' + pth('设置', 'MCP', 'MCP 服务器') + '，点击 ' + pth('添加') + '。',
      '选择 ' + pth('从 JSON 导入') + ' 直接粘贴下方配置；或手动创建后类型选择 <b>可流式传输 HTTP（streamableHttp）</b>，并填写服务地址与请求头 <code>Authorization: Bearer &lt;你的令牌&gt;</code>。',
      '保存后启动并查看工具，确认工具列表加载成功。',
      '绑定到智能体：' + pth('工作') + ' → 智能体菜单 → ' + pth('编辑') + ' → ' + pth('MCP') + ' 中启用该服务器，随后回到对话提问。',
    ]) +
    '<div class="capg-fig-row">' +
      fig('cap-cherry-list.webp', 'Cherry Studio MCP 设置页面中的服务器列表、搜索和添加入口',
        'MCP 设置页：服务器列表、搜索与添加入口（图源：Cherry Studio 官方文档）') +
      fig('cap-cherry-add.webp', 'Cherry Studio MCP 服务器的快速创建、从 JSON 导入和手动创建方式',
        '添加服务器：快速创建、从 JSON 导入与手动创建（图源：Cherry Studio 官方文档）') +
    '</div>' +
    codeBlock('capg-cherry', 'Cherry Studio · 从 JSON 导入', cfg('campus-news', 'streamableHttp'), '已复制 Cherry Studio 配置')
  );

  const sec10 = sec('capg-10', '10', 'Skills 技能包',
    '<p>插件广场中的 Skills 是 <code>SKILL.md</code> 技能包，本身不直接访问数据，需要依赖对应的公开 MCP 提供工具；调用仍走个人接入令牌、限流与审计。</p>' +
    steps([
      '<b>先接入依赖 MCP</b>：在能力详情页查看「依赖能力」，按对应 MCP 章节完成配置（例如「校园新闻简报」依赖「校园新闻资讯」）。',
      '<b>获取技能文件</b>：在能力详情页点击「复制 SKILL.md」，保存为 <code>&lt;技能名&gt;/SKILL.md</code>（包含 frontmatter 与正文）。',
      '<b>导入客户端</b>：WorkBuddy 在技能 / 扩展设置中导入或粘贴；Qoder 将 <code>SKILL.md</code> 放入技能目录或通过技能入口导入；XixiBuddy 安装 / 启用对应校园插件后直接使用。',
      '<b>提问使用</b>：新建会话，按技能适用场景提问，例如“把最近一周的校园新闻整理成简报”。',
    ]) +
    tip('info', '以客户端当前版本为准',
      '各客户端对 Skill 目录与导入入口的约定不同，且可能随版本变化，具体路径以客户端官方说明为准。技能只是提示词与流程编排，不会绕过 MCP 的令牌校验与只读限制。')
  );

  const sec11 = sec('capg-11', '11', '常见问题与排障',
    faq('提示 401 Unauthorized / 需要认证',
      '<p>按顺序检查：① <code>headers</code> 中是否包含 <code>Authorization</code>，值为 <code>Bearer </code> + 令牌，<b>Bearer 后有一个空格</b>；② <code>headers</code> 是否与 <code>url</code> 同级、位于服务器对象内部；③ 令牌是否被重置或已过期（有效期 180 天）。到本页右上角「我的接入」确认令牌状态，重置后需要把各客户端配置换成新令牌。</p>') +
    faq('提示 429 Too Many Requests',
      '<p>触发了限流：按令牌 60 次/分、按 IP 120 次/分。稍等一分钟再试，避免让智能体循环批量调用；正常问答不会触及阈值。</p>') +
    faq('保存后显示连接失败 / 红色状态',
      '<p>检查：① 服务地址是否完整（<code>https://aicenter.wxut.edu.cn/mcp/campus-news</code>）；② JSON 语法是否正确（逗号、引号、花括号成对）；③ <code>url</code> 与 <code>headers</code> 的层级是否写错；④ 保存后重新连接或重启该服务器。仍失败可复制本页「通用配置示例」重新粘贴，排除手动改错。</p>') +
    faq('已连接，但提问时没有调用工具',
      '<p>确认处于 <b>智能体 / Agent</b> 模式（不是普通问答模式），并已打开该服务器的启用开关；部分客户端在首次调用工具时会弹出授权提示，需要点击允许；问题尽量明确，例如“用校园新闻工具查一下最近一周的学校要闻”。</p>') +
    faq('客户端不支持自定义请求头（headers）怎么办',
      '<p>先升级到最新版本；仍不支持时，可改用 WorkBuddy、WorkBuddy Code / CodeBuddy、TRAE、Cherry Studio、文心快码等支持请求头的客户端，或使用 DSH / XixiBuddy 安装插件（令牌由客户端自动注入，无需手动填 Header）。</p>') +
    faq('配置里的 "type" 字段到底填什么',
      '<p>WorkBuddy 桌面 / WorkBuddy Code IDE / Cherry Studio 用 <code>streamableHttp</code>；CodeBuddy CLI 与文心快码用 <code>http</code>；TRAE 与通用示例可省略，客户端会自动识别。若客户端提示不识别 <code>type</code> 或连接异常，删除该行仅保留 <code>url</code> 与 <code>headers</code> 再试。</p>') +
    faq('为什么有的能力没有服务地址、不能复制配置',
      '<p>「校内授权」能力（校园数据、制度政策等）已统一改为<b>个人接入令牌 + 统一网关</b>：可使用上方「校内数据与制度 MCP」清单中的 <code>/mcp/xixi-*</code> 地址，或直接在 XixiBuddy 安装对应插件。状态为「建设中」的能力完成口径审核与上架后才提供接入配置。</p>') +
    faq('我是学院教师，能查其他学院的数据吗',
      '<p>不能。令牌身份会实时映射到账号所属学院，网关只暴露并强制执行本学院范围：跨学院工具、跨学院学院参数、全校对比/教职工维度等都会被拦截并记录审计。全校 / 校领导 / 管理员账号按全校范围放行。</p>') +
    faq('WorkBuddy 等第三方客户端怎么用学院数据',
      '<p>和公开 MCP 配置方式一样，把 <code>url</code> 指向 <code>https://aicenter.wxut.edu.cn/mcp/xixi-campus-all</code>（或具体 <code>xixi-college-*</code> / <code>xixi-policy-*</code>），<code>headers</code> 填 <code>Authorization: Bearer &lt;个人令牌&gt;</code>。不用传学院或数据范围参数，网关按令牌所属账号自动限定；可参考本页「校园数据 · 第三方客户端通用配置示例」。</p>') +
    faq('在哪里查看我的数据范围',
      '<p>本页顶部令牌卡片和右上角「我的接入」都会显示当前账号的数据范围（如「本学院数据范围（机械工程学院）」「全校数据范围」「仅公开能力（无学籍数据范围）」）。范围来源于学校账号主数据与权限配置，管理员调整后最长约 1 分钟自动生效。</p>') +
    faq('重置令牌后需要改哪里',
      '<p>到各客户端的 MCP 配置里把旧令牌替换成新令牌，保存后重新连接即可。XixiBuddy 插件由客户端自动同步令牌，无需手动修改；重置后旧令牌立即失效。</p>') +
    faq('要同时用多个公开 MCP 怎么配',
      '<p>把多个服务器条目都放进同一个 <code>mcpServers</code> 对象，每个能力使用不同的键名（如 <code>campus-news</code>、<code>library-catalog</code>），共用同一个 <code>Authorization</code> 令牌；保留配置文件中已有的其他服务器，不要整文件覆盖。</p>')
  );

  const sec12 = sec('capg-12', '12', '安全与数据边界',
    '<ul class="capg-ul">' +
      '<li><b>只读访问</b>：公开 MCP 与校内数据 / 制度 MCP 均仅提供查询类工具，不提供写入、修改、删除、代报名等写操作。</li>' +
      '<li><b>个人令牌</b>：每个请求携带 <code>Authorization: Bearer &lt;令牌&gt;</code>；令牌与校内统一身份认证账号绑定，服务端只保存哈希与密文，默认有效期 180 天，可在「我的接入」重置。令牌不包含固定学院或固定范围，每次请求按账号实时身份判定。</li>' +
      '<li><b>调用限制与审计</b>：按令牌限流 60 次/分（按 IP 120 次/分），所有调用留痕审计；未携带或令牌失效返回 401，超限返回 429，越权访问会被网关拦截并记录。</li>' +
      '<li><b>数据范围</b>：<b>学院账号</b>仅可查询本学院数据（跨学院工具、跨学院参数、全校/教职工维度均被拦截）；<b>全校 / 校领导 / 管理员</b>可按全校范围访问；<b>无学院归属账号</b>默认仅可使用制度政策与公开能力。公开能力不开放个人明细字段，校内数据 MCP 中面向个人的结果仅返回给有权限的账号，不得二次分发。</li>' +
      '<li><b>令牌保管</b>：含令牌的客户端配置只保存在本机，不要提交到 Git 仓库、截图或群聊；怀疑泄露请立即重置令牌并更新配置。</li>' +
      '<li><b>官方审核上架</b>：一期仅发布信息化与数据服务中心审核的官方能力，院系 / 部门上架流程见插件广场「申请上架」。</li>' +
    '</ul>' +
    tip('info', '遇到问题如何反馈',
      '涉及能力数据口径、工具返回或接入异常，请联系信息化与数据服务中心；你也可以先在插件广场查看对应能力详情页的工具清单、数据来源与更新日期。')
  );

  const footer = admin
    ? '<div class="capg-foot">' +
        '<div><b>准备好接入了吗？</b>复制任一 MCP 的配置，或直接去插件广场挑一个能力开始。</div>' +
        '<div class="capg-foot-actions">' +
          '<a class="v2-btn ghost" href="#/cap">' + icon('back', 14) + '返回插件广场</a>' +
          '<a class="v2-btn" href="#/cap">去广场挑选能力' + icon('right', 14) + '</a>' +
        '</div>' +
      '</div>'
    : '<div class="capg-foot">' +
        '<div><b>准备好接入了吗？</b>复制本页任一 MCP 配置到客户端即可开始；令牌与数据范围可随时在「我的接入」查看或重置。</div>' +
        '<div class="capg-foot-actions">' +
          '<button type="button" class="v2-btn" data-open-modal="myaccess">' + icon('lock', 14) + '查看我的令牌与数据范围</button>' +
        '</div>' +
      '</div>';

  return '<div class="capg-wrap">' + heroHtml(admin) +
    '<div class="capg-layout">' + navHtml(admin) +
      '<article class="capg-article">' +
        sec01 + sec02 + sec03 + sec04 + sec05 + sec06 + sec07 + sec08 + sec09 + sec10 + sec11 + sec12 + footer +
      '</article>' +
    '</div>' +
  '</div>';
}
