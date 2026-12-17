# dsh-terms · 术语树

把回复里看不懂的新名词，收成**按工作区保存**的知识树：术语是键，你自己的理解是值。

> 起因：一轮回答丢出 3 个新名词，你手动一问一答，下一轮又冒出 3 个——回头全忘了谁挂在谁下面。
> 这个插件让你把名词从回复里「摘」下来，按父子关系攒成树，每个节点再补上自己的一句话理解。

完整操作说明、手势表、数据结构和接口错误码见 [使用手册](docs/dsh-terms-使用手册.md)；客户端分层、依赖规则与维护清单见 [客户端模块化架构](docs/客户端模块化架构.md)。

## 功能

- **四个入口与选词悬浮条**：每条 assistant 回复的操作栏有 `✎`，点它把该回复记为待收词来源并打开右栏；输入框上方的 `🌿` 只打开右栏；右栏常驻「术语树」标签页（标题显示 `术语树 · v8-notes`）；开始页有引导卡片。聊天选区悬浮条里的 `🌿 收进术语树` 也可暂存选区，无需先点 `✎`。
- **划词先暂存，不直接入库**：点 `✎` 后出现「来自这条回复 · 在正文里拖选要收的词」横幅。只在该回复正文里拖选、停稳约 **0.55 秒**才自动暂存；选区变化会重置计时，规范化空白后超过 200 字符、跨回复或落在排除区域都不收。暂存只进待收框，点胶囊的 `×` 可移出，不改树、不写盘。「忽略这条消息」同时清掉待收词和整个待收框。
- **层级父节点选择器**：收词卡的「挂到」是白底黑字的自定义下拉框，首项是「🌳 根节点」，其余术语按父子关系缩进成真正的层级树，父节点可点 `▸/▾` 折叠或展开整棵后代；点选后触发器显示完整路径（如 `数据库 › 索引`）。无搜索框、无 800 节点上限。未手动选择前默认跟随当前焦点；**无焦点时保持未选，根节点也必须自己明确选**。手动文本每行一个或用逗号、顿号、分号分隔，每批取前 50 项，`Ctrl/⌘ + Enter` 或「添加」提交。待收胶囊和手动文本一起提交，先挂到所选父节点；同名 `term`（忽略大小写）复用已有节点而不新建、不改父节点/理解/状态，只有携带非空 `messageId` 的入项才可能追加来源（按 `sessionId + messageId + quote` 判重，追加时客户端只留最后 20 条）。成功后提示「已添加 N 个术语」（N 是新建数），清空待收状态并把焦点、选中移到本批第一项对应的节点。409 失败不自动重试，详见接口与冲突说明。
- **树图手势与焦点**：纵向树图，单击节点看详情，双击节点切换焦点（详情卡 `◎ 设为焦点` / `◉ 当前焦点` 亦可切换），双击空白执行「适应宽度」；滚轮上下、`Shift + 滚轮` 左右、`Ctrl + 滚轮` 以光标为中心缩放（35%–240%）、按住左键拖动平移。焦点节点带强调描边和光晕，焦点到祖先的连线加粗高亮；虚拟根到顶层术语的连线不属于焦点链。焦点只在客户端内存中。
- **详情卡、自动高度与专注写**：状态三态 `草稿`（琥珀）/ `学习中`（蓝）/ `已掌握`（绿），点击即保存；「我的理解」需点「保存」，普通模式默认最小 150px、随内容自动长高到 460px，也可手动往下拖；折叠详情卡或换选节点按需显示。标题行「⤢ 放大写」进入专注写：隐藏树图和收词栏，详情卡及输入框占满面板剩余高度，「▾ 返回树图」退出；切换/取消选中或折叠详情也会退出。新建子概念只是展开收词卡并预选当前节点为父节点，不会立刻建空节点。
- **保存与快捷键**：详情卡按钮行提供「保存」和「✓ 已掌握」两个动作。`Ctrl/⌘ + S`：保存理解；若节点还是「草稿」且写入的是非空内容，保存成功后自动转为「学习中」。`Ctrl/⌘ + Alt + S` 或点「已掌握」按钮：保存当前理解并标记为「已掌握」。快捷键在术语树面板内生效（输入框里或面板任意位置，未选中节点/正在保存时不触发，中文输入法组合中不触发，`Shift` 组合不处理，长按重复忽略）。保存成功会在面板顶部弹出绿色 Toast，停留约 **4.5 秒**后再淡出。
- **来源会话可追溯**：选中节点后，详情卡「来源会话」列出该术语所有来源的会话胶囊（按会话去重，显示会话标题，取不到标题时显示截短的会话 ID）。点击胶囊调用宿主 `uiWorkspace.openSession` 跳回对应会话回看完整解释，并弹出「已跳转到来源会话：{标题}」提示。「来源原文」则列出所有不重复的非空选词原文（最多 4 条），不再只显示第一条。旧来源未记录会话或消息 ID 时会如实显示「未记录」或只保留可用的原文，不会把别的来源冒记到它上面。
- **卡片折叠、右侧滚动**：右栏整块可纵向滚动；收词输入框自动高度 64–220px。收词卡展开时显示「收起 ▾」，收起后成为「＋ 收词」（有待收词时带 ` · N`；无障碍标签 `collect.expand` 为「展开收词栏」）。收词卡只在「无待收词 → 有待收词」和树为空时自动展开，其余尊重折叠选择。详情卡展开/折叠为「收起 ▾」/「展开 ▸」，折叠不清数据，换选节点自动展开。
- **绿色成功提示条**：绿色 Toast 固定在面板可视区顶部居中，带 `✓`，不拦截点击。保存理解的三种结果分别为：「保存成功 · 状态自动转为「学习中」」（草稿首次非空保存）、「保存成功 · 已标记为「已掌握」」（点「已掌握」或 `Ctrl/⌘ + Alt + S`）、「保存成功 · 我的理解已更新」（其他普通保存）；这三类保存提示停留约 **4.5 秒**后淡出。单独切换状态仍显示「保存成功 · 状态改为「状态名」」，跳转来源会话提示约 2.8 秒。跳转成功、失败或无会话记录分别提示「已跳转到来源会话：{标题}」「跳转失败：{详情}」「这条来源没有记录会话，无法跳转。」。失败（含 409 冲突）不弹成功条；添加成功的普通文字提示不是这个 Toast。
- **删除语义**：只删当前节点、不级联；它的直接子概念实际改挂到被删节点的 `parentId`（只有被删节点本身是根级时，子概念才成为顶层）。

## 界面文案键（运行期）

Client 通过 `ctx.locale.register('dsh-terms', { zh: ZH, en: EN })` 注册字典，界面实际显示的是这份字典；`v7` 与 `v8` 新增的按键、来源、Toast、选择器文案也都只在内联字典中。源码真源是 `src/client/locales/zh.cjs` 与 `src/client/locales/en.cjs`，它们会被构建进根目录的 `client.js`。仓库里的 `locale/*.json` 是独立语言文件，**不是运行期真源**，可能缺键或与界面不一致。

| 文案键 | 中文值 | 用在哪里 |
| --- | --- | --- |
| `action.label` | `收词` | 回复收词动作的字典标签；实际渲染 `✎`，其 aria-label/悬停提示用 `action.title` |
| `action.title` | `把这条回复里的新名词收进术语树` | `✎` 的提示与无障碍标签 |
| `dock.label` | `术语` | 输入框上方入口的字典标签；实际渲染 `🌿`，其提示用 `dock.title` |
| `dock.title` | `打开术语树` | `🌿` 的提示与无障碍标签 |
| `guide.desc` | `把回复里的新名词收成一颗知识树` | 开始页引导卡片描述 |
| `tab.title` | `术语树` | 右栏标签页标题；面板标题显示 `术语树 · v8-notes` |
| `collect.fromMessage` | `来自这条回复 · 在正文里拖选要收的词` | 点 `✎` 后的待收词横幅正文 |
| `collect.clearPending` | `忽略这条消息` | 清除待收词与整个待收框的按钮 |
| `collect.stagedHint` | `在回复正文里拖选文字：会先进入下面的待收框，再选好「挂到」哪个节点后点添加。` | 待收词状态下收词卡内的说明 |
| `collect.pickParent` | `请先选择要挂到哪个节点下（根节点也要自己选）。` | 未选父节点时的提示 |
| `collect.open` | `＋ 收词` | 收起的收词卡按钮可见文字；有待收词时追加 ` · N` |
| `collect.added` | `已添加 {n} 个术语` | 添加成功后顶部普通提示，`{n}` 为新建节点数 |
| `selection.collect` | `收进术语树` | 选区悬浮条按钮（渲染为 `🌿 收进术语树`） |
| `selection.exists` | `「{term}」已在树里，已补一条来源` | 划词暂存命中已有术语的提示；暂存步骤实际只选中旧节点，不改来源 |
| `graph.hint` | `滚轮上下滑动 · Shift+滚轮左右 · Ctrl+滚轮缩放 · 双击空白复位` | 树图上方手势提示 |
| `note.focusOn` | `⤢ 放大写` | 进入专注写的按钮 |
| `note.focusOff` | `▾ 返回树图` | 退出专注写的按钮 |
| `toast.noteSaved` | `保存成功 · 我的理解已更新` | 保存理解成功的绿色 Toast |
| `toast.noteSavedLearning` | `保存成功 · 状态自动转为「学习中」` | 草稿首次写入非空理解并保存成功的绿色 Toast（停留约 4.5 秒） |
| `toast.knownSaved` | `保存成功 · 已标记为「已掌握」` | 点「已掌握」或 `Ctrl/⌘ + Alt + S` 保存并掌握的绿色 Toast（停留约 4.5 秒） |
| `toast.statusSaved` | `保存成功 · 状态改为「{status}」` | 切换状态成功的绿色 Toast，`{status}` 用本地化状态名替换 |
| `toast.jumped` | `已跳转到来源会话：{title}` | 点击来源会话胶囊跳转成功后的提示 |
| `toast.jumpFailed` | `跳转失败：{detail}` | 宿主界面服务不可用或跳转抛错时的提示 |
| `toast.noSession` | `这条来源没有记录会话，无法跳转。` | 来源缺 `sessionId` 时的提示 |
| `node.sourceSessions` | `来源会话` | 详情卡来源区块第一行的标题 |
| `node.sourceUnknown` | `未记录` | 来源里有原文但没有可显示的会话 ID 时的占位 |
| `node.sourceQuote` | `来源原文` | 每条来源原文前的标签 |
| `node.jumpTitle` | `点击跳转到这条来源会话` | 来源会话胶囊的悬停提示前缀 |
| `note.known` | `已掌握` | 保存按钮旁的「保存并标记已掌握」按钮文字 |
| `note.knownDone` | `✓ 已掌握` | 当前节点状态已是 `known` 时的按钮文字 |
| `note.saveTip` | `保存我的理解（Ctrl/⌘ + S）` | 「保存」按钮的悬停提示 |
| `note.knownTip` | `保存并标记为「已掌握」（Ctrl/⌘ + Alt + S）` | 「已掌握」按钮的悬停提示 |
| `note.shortcutHint` | `快捷键：Ctrl/⌘ + S 保存 · Ctrl/⌘ + Alt + S 保存并标记已掌握` | 详情卡按钮行下方的小字提示 |
| `picker.listLabel` | `选择要挂到的父节点` | 父节点选择器触发器与弹层的无障碍标签 |
| `picker.collapse` / `picker.expand` | `折叠子节点` / `展开子节点` | 父节点选择器里 `▾/▸` 折叠开关的悬停提示 |
| `card.collapse` | `收起` | 两张卡片展开时的折叠按钮前缀，显示「收起 ▾」 |
| `card.expand` | `展开` | 详情卡折叠后的展开按钮前缀，显示「展开 ▸」 |
| `collect.expand` | `展开收词栏` | 收起的收词按钮的 aria-label，可见文字见 `collect.open` |
| `error.conflict` | `术语树刚在别处被修改，已刷新到最新版本，请重试。` | 409 刷新后的提示；不自动重试 |

## 数据位置

每棵术语树存在**当前工作区**里，跟着项目走、可提交进 git：

```
<工作区>/.dsh/terms/terms.json
```

结构（版本化，预留迁移空间）：

```json
{
  "version": 1,
  "rev": 3,
  "updatedAt": "2026-12-14T00:00:00.000Z",
  "terms": [
    {
      "id": "t_xxx",
      "term": "逆波兰",
      "aliases": [],
      "parentId": null,
      "note": "后缀表达式，操作数在前、运算符在后",
      "status": "learning",
      "sources": [{ "sessionId": "s1", "messageId": "m1", "turn": "turn-1", "quote": "逆波兰" }],
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

- 写盘是**临时文件 + rename** 的原子写，不会写一半留下坏文件。Host 读入/写入会用 `normalizeDoc` 规整字段：悬空 `parentId` 置 `null`、打断父子环、未知状态归为 `draft` 等。
- 提交带 `rev` 版本号，冲突时 Host 返回 `409 TERMS_CONFLICT` + 最新文档（不写入），Client 刷新到最新版本并提示重试，**不会自动重试或合并**，需要用户看清最新内容后再次操作。
- Host 规整上限：最多 5000 个节点；`id` 128 字符、`term` 200 字符、`note` 4000 字符、`aliases` 最多 20 条（每个 200 字符）；每个节点 `sources` 最多保留 50 条，每条 `sessionId` / `messageId` / `turn` / `quote` 分别截到 200 / 200 / 64 / 500 字符。客户端向已有节点追加来源时只用 `slice(-20)` 保留最后 20 条。整份 POST 请求体上限 2 MiB。详见使用手册的「数据与接口」章。
- 树按**工作区**保存，同一工作区的不同会话共用这一份文件；`focusId`、选中项、待收词与待收框、父节点选择、未保存的理解草稿、折叠与专注写状态只在客户端内存，不写入文件，也没有实时推送。

## 安装

本地目录安装（推荐，方便改代码）：

```
plugin_manager install_bundle → target: "<本仓库根目录>"   # 解析到包含 package.json 的目录
```

安装后到插件页启用。修改客户端源码后要先运行 `npm run build:client` 重新生成根目录的 `client.js`（不要直接改生成物）；`client.js` 更新后当前桌面端会自动热重载，若界面没有更新，刷新页面或重启应用即可。

> 注意：Host 端只依赖宿主本来就有的 `webServer` 服务，不 import 任何 `@deepseek-ai/*` 包，避免 `link:`/`file:` 安装时被当成 npm 依赖去解析。

## 接口

Host 用宿主 webServer 在**本机回环**上起了一个接口，Client 用 `fetch` 调用：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/dsh-terms/tree?cwd=<绝对路径>` | 读取整棵树，文件不存在返回空文档 |
| POST | `/api/dsh-terms/tree` | 提交整棵树；需回环地址 + `x-dsh-terms: 1` 请求头；`rev` 不匹配返回 409 |

POST 的请求体是 `{ cwd, doc }`，语义为**整树覆盖**：成功时 Host 把 `rev` 写成当前值 + 1、`updatedAt` 写成服务器当前时间，并返回 `{ ok: true, file, doc }`。Client 用同源相对路径调用；Host 对 POST 的实际校验是回环 `remoteAddress`（`127.0.0.1` / `::1` / `localhost`，先去 `::ffff:` 前缀）与固定请求头 `x-dsh-terms: 1`。冲突返回 `409` 且 `error.code` 为 `TERMS_CONFLICT`，其它错误码、字段限制和数据结构以 [使用手册](docs/dsh-terms-使用手册.md) 为准。

## 自测

在仓库根目录（`package.json` 所在目录）的 PowerShell 中：

```powershell
node --check index.js
npm run build:client     # 从 src/client/**/*.cjs 生成根 client.js
npm run check:client     # 只校验 client.js 是否最新，不写盘
node --check client.js
npm test                 # 先校验产物最新，再跑 Node 测试
```

脚本一览：

| 脚本 | 实际作用 |
| --- | --- |
| `npm run build:client` | 运行 `node tools/build-client.mjs`，重新生成根目录 `client.js`；零第三方依赖。 |
| `npm run check:client` | 运行 `node tools/build-client.mjs --check`，只读比较源码合成结果与现有产物。 |
| `npm run pretest` | 自动运行 `npm run check:client`；产物过期时不继续测试。 |
| `npm test` | 先由 `pretest` 校验产物，再运行 `node --test tests/*.test.mjs`。 |

当前共 **55 个 Node 自动测试**（Host 14 个、客户端 41 个），全部使用 Node 内置 `node:test`/断言，不需要安装第三方测试包：

| 测试文件 | 覆盖内容 |
| --- | --- |
| `tests/terms.test.mjs` | Host：文档归一化、读盘/原子写、GET/POST、权限与 409 冲突（14）。 |
| `tests/client-modules.test.mjs` | 兼容模块 `utils`/`layout`、`store.stage` 与生成物同步（4）。 |
| `tests/client-architecture.test.mjs` | 静态架构护栏：模块清单、依赖无环、纯领域、唯一业务 fetch、组件边界、行数上限（7）。 |
| `tests/client-theme.test.mjs` | 主题语义变量静态守卫：只引用已核实宿主 alias，三态颜色走 warn/business/success 变量（4）。 |
| `tests/client-domain.test.mjs` | 纯术语/树/状态机/笔记/收词领域规则（6）。 |
| `tests/client-repository.test.mjs` | 传输请求、仓储归一化、409/HTTP/协议/网络错误分类（5）。 |
| `tests/client-state.test.mjs` | reducer 与 store：并发读取、按 cwd 串行写、冲突/失败、显式保存、状态与收词（15）。 |

**验证范围说明**：自动测试都在 Node 层完成，仓库不依赖 jsdom；本轮主代理另在仓外临时用 jsdom 冒烟了面板挂载、节点详情、显式保存 POST 与保存成功 Toast（模拟宿主与 fetch），但它不等于真实 DSH 桌面端交互或视觉验收。改动界面、选区、快捷键、宿主接入或兼容性后，仍需在真实桌面端按 [使用手册](docs/dsh-terms-使用手册.md) 手动验收，不能仅凭自动测试通过就宣称真机已验收。

## 客户端源码结构

宿主只加载插件 `package.json` 的单个 `"./client"` 脚本，因此客户端采用「**源码多模块 + 零依赖构建器合成单文件**」：

- **可维护源码**：`src/client/` 下共 **32 个 CommonJS 文件（`.cjs`）**，其中 2 个是中英文运行期词典；每个源码文件职责集中并各自 `module.exports`。
- **构建器**：`tools/build-client.mjs`，无第三方依赖；递归收集 `src/client/**/*.cjs`，用 Node 的 `vm` 做语法校验、静态检查相对 `require` 与 `react` 外部依赖，再生成根目录 `client.js`（带 `window.__ModuleLoader__.load({ id: 'dsh-terms', factory })` 包装和轻量模块运行时）。
- **生成物**：根目录 `client.js`，**自动生成、请勿手改**，手工改动会在下次构建时被覆盖；发布/安装仍只依赖这个单文件，DSH 不需要认识 `src/`。
- **Host 端**：`index.js` 保持单文件，负责 `terms.json` 读取、规整、原子写与回环 HTTP 接口；模块化只发生在客户端源码。
- **依赖方向**：`domain/` 是纯业务规则；`data/` 只负责传输与仓储；`state/` 只有纯 reducer 与执行器 store；`components/` 以展示组件为主，`TermsPanel` 是唯一大型编排容器；`session.cjs`/入口仍负责宿主接线。具体规则、状态流和扩展清单见 [客户端模块化架构](docs/客户端模块化架构.md)。

```text
src/client/
├─ index.cjs                    入口：只注册右栏标签、动作槽位、输入框按钮、划词动作与词典
├─ runtime.cjs                  React/hooks 适配，唯一直接 require('react') 的文件
├─ runtime/terms.cjs            浏览器端 store 单例组合
├─ session.cjs                  工作区/会话读取、标题与跳转（宿主接触点）
├─ selection.cjs                划词来源容器与选区合法性辅助
├─ constants.cjs styles.cjs layout.cjs utils.cjs beacon.cjs
├─ locales/
│  ├─ zh.cjs                   运行期中文词典
│  └─ en.cjs                   运行期英文词典
├─ domain/                      纯业务规则，不碰 React/DOM/网络/仓储
│  ├─ terms.cjs                 名称规范化、创建术语/来源、手动解析
│  ├─ tree.cjs                  路径、祖先链、子节点、删除重挂
│  ├─ status.cjs                三态掌握状态机
│  ├─ notes.cjs                 笔记保存/状态变更的纯计划
│  └─ collection.cjs            暂存校验与收词规划/来源去重
├─ data/                        传输与仓储
│  ├─ httpTransport.cjs         唯一业务 fetch：请求头、JSON、取消信号
│  └─ termsRepository.cjs       文档归一化、HTTP/网络/协议/409 分类
├─ state/
│  ├─ workspaceReducer.cjs      每工作区纯状态迁移
│  └─ store.cjs                 按 cwd 分桶、读合并、写串行与依赖编排
└─ components/
   ├─ TermsPanel.cjs            容器：读写编排、DOM/选区/快捷键/宿主 UI
   ├─ TermGraph.cjs             树图与焦点链
   ├─ CollectSection.cjs        收词区（输入、挂载、暂存管理）
   ├─ TermDetailSection.cjs     节点详情、笔记编辑与状态动作
   ├─ ParentPicker.cjs          层级父节点选择器
   ├─ CollectAction.cjs         助手回复「收词」桥
   ├─ DockButton.cjs            输入框上方入口
   ├─ SelectionCollect.cjs      划词动作桥
   ├─ ToastFeedback.cjs         成功/通知浮层
   ├─ Tip.cjs                   小型悬浮提示
   └─ PanelBoundary.cjs         面板错误边界与诊断
```

## 边界

- **严格树，单父**：每个节点只有一个 `parentId`，不是多父 DAG。Host 不强制 `term` 唯一，但当前界面添加时会按名称（忽略大小写）复用已有节点：不新建，也不改它的父节点、理解或状态。Host 会把悬空的 `parentId` 置为 `null` 并打断父子环。当前界面不提供已有术语的重命名、拖拽换父或别名编辑。
- **按工作区保存**：同一工作区的不同会话共用一棵树；不按会话拆分，也没有跨工作区聚合、多设备同步或实时推送。并发写靠 `rev` 乐观校验，409 时刷新并提示重试，不合并、不自动重试。
- **不调用模型自动抽词**：不会自动从回复生成候选词或 AI 理解草稿；术语只来自划词选中或手动输入，`note` 和 `status` 由你维护。
- **不注入上下文**：不会把术语或理解注入模型提示词 / 对话上下文，不影响模型回答。
- **不改写回复正文、不做 inline 高亮**：入口只来自宿主提供的插槽：回复操作栏 `✎`、输入框上方 `🌿`、右栏标签、开始页引导卡片，以及选区悬浮操作条里的「收进术语树」。未实现 Markdown / Anki 导出、全局搜索、复习或跨工作区视图。
