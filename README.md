# dsh-terms · 术语树

把回复里看不懂的新名词，收成**按工作区保存**的知识树：术语是键，你自己的理解是值。

> 起因：一轮回答丢出 3 个新名词，你手动一问一答，下一轮又冒出 3 个——回头全忘了谁挂在谁下面。
> 这个插件让你把名词从回复里「摘」下来，按父子关系攒成树，每个节点再补上自己的一句话理解。

本 README 是仓库内唯一公开说明；更完整的操作手册与内部架构文档只在本地 `docs/` 维护，不随仓库发布。当前工作台的构建标识是 **`v9-atelier`**。

## 功能

- **四个入口与选区收词**：每条 assistant 回复的操作栏有 `✎`，点它把该回复记为待收词来源并打开右栏；输入框上方的 `🌿` 只打开右栏，右栏提供常驻的「术语树」标签页；开始页有引导卡片。聊天选区悬浮条里的 `🌿 收进术语树` 也可暂存选区，无需先点 `✎`。缺少可用工作区时会明确提示 `error.noWorkspace`，不会把数据写到别处。
- **v9 现代工作台**：顶栏总览显示三态术语计数、掌握率，并提供「收词」、侧栏开关和刷新按钮。宽屏下左侧是带搜索和状态筛选的术语索引卡片，中间是纵向树图和树图手势帮助，右侧是可调宽的术语详情栏；窄屏切换成单画布 + 覆盖式详情抽屉。专注写模式隐藏树图、索引与侧栏，让详情编辑区占满面板。
- **收词先进入浮层，不直接落盘**：点 `✎` 后出现「来自这条回复 · 在正文里拖选要收的词」提示；只在该回复正文里拖选，停稳约 **0.55 秒**才自动暂存到待收区。规范化空白后超过 200 字符、跨回复或命中排除区域不收。暂存只更新内存，不改树、不写盘；点待收词胶囊的 `×` 可移出，「忽略这条消息」清掉待收词和整个待收框。「＋ 收词」打开收词浮层：待收胶囊与手动输入一起提交（手动文本每行一个，或用逗号、顿号、分号分隔，每批取前 50 项）。
- **父节点必须显式选择**：「挂到」是白底黑字的层级父节点选择器，首项为「根节点」，其余术语按父子关系缩进；父节点可折叠/展开整棵后代，选中后显示完整路径（如 `数据库 › 索引`）。未手动选择前默认跟随当前焦点；**无焦点时保持未选，根节点也必须自己明确选**。`Ctrl/⌘ + Enter` 或「添加」提交。先挂到所选父节点；同名 `term`（忽略大小写）复用已有节点而不新建、不改父节点/理解/状态，只有携带非空 `messageId` 的入项才可能追加来源（按 `sessionId + messageId + quote` 判重）。成功后提示「已添加 N 个术语」（N 为新建数），清空当次待收快照并把焦点/选中移到首个新节点对应的节点。
- **纵向树图手势与焦点**：单击节点查看详情，双击节点切换焦点（详情区也可设/清焦点），双击空白执行「适应宽度」；滚轮上下、`Shift + 滚轮` 左右、`Ctrl + 滚轮` 以光标为中心缩放（35%–240%）、按住左键拖动平移。焦点节点带强调描边和光晕，焦点到祖先的连线加粗高亮；虚拟根到顶层术语的连线不属于焦点链。焦点只在客户端内存中，空树画布提供直接收词的引导。
- **详情、理解与显式保存**：状态三态为 `草稿` / `学习中` / `已掌握`，点击状态按钮才保存状态；「我的理解」需点「保存」，不会自动保存。普通模式笔记框随内容自动增高到合理上限，也可专注写。`Ctrl/⌘ + S` 保存理解；若节点还是「草稿」且写入非空内容，保存成功后自动转为「学习中」。`Ctrl/⌘ + Alt + S` 或「已掌握」按钮保存当前理解并标记为「已掌握」。快捷键在术语树面板内生效，输入法组合中、未选中节点或正在保存时不触发；长按重复忽略。保存成功会弹出绿色 Toast（三类保存结果分别提示，停留约 **4.5 秒**），失败或 409 冲突不弹成功条且保留未保存草稿。
- **来源会话与原文可追溯**：详情区列出该术语去重的来源会话胶囊（取不到标题时显示截短会话 ID），点击调用宿主 `uiWorkspace.openSession` 跳回来源会话；同时列出去重后的非空「来源原文」。旧来源缺会话或消息 ID 时如实显示「未记录」或只保留可用原文，不会把别的来源冒记到它身上。跳转成功、失败或无会话记录分别给出明确提示。
- **删除语义**：只删当前节点、不级联；它的直接子概念改挂到被删节点的 `parentId`（仅当被删节点本身是根级时，子概念才成为顶层）。删除前有确认提示。
- **冲突保护**：写请求带文档版本号 `rev`；别处已修改时 Host 返回 `409 TERMS_CONFLICT` 与最新文档。Client 刷新到最新版本并提示用户重做，**不自动重试、不合并、不覆盖**，刷新后的界面也不保留旧的成功提示。

## 界面文案键（运行期）

Client 通过 `ctx.locale.register('dsh-terms', { zh: ZH, en: EN })` 注册词典。源码真源是 `src/client/locales/zh.cjs` 与 `src/client/locales/en.cjs`，它们会被构建进根目录的 `client.js`；中英文键的一致性由 `client-workbench` 测试守卫。仓库根目录的 `locale/*.json` 是独立语言文件，**不是运行期真源**，可能缺键或与界面不一致。

以下为当前主要运行期键摘录（完整键值以两份 `.cjs` 为准）：

| 文案键 | 中文值 | 用在哪里 |
| --- | --- | --- |
| `meta.title` | `术语树` | 插件元数据标题 |
| `tab.title` | `术语树` | 右栏标签页与顶栏品牌标题 |
| `guide.desc` | `把回复里的新名词收成一颗知识树` | 开始页引导卡片描述 |
| `action.label` | `收词` | 回复收词动作的字典标签；实际渲染 `✎` |
| `action.title` | `把这条回复里的新名词收进术语树` | `✎` 的提示与无障碍标签 |
| `dock.label` | `术语` | 输入框上方入口的字典标签；实际渲染 `🌿` |
| `dock.title` | `打开术语树` | `🌿` 的提示与无障碍标签 |
| `top.subtitle` | `键是你的新名词 · 值是你的理解` | v9 顶栏副标题 |
| `stats.aria` / `stats.mastery` | `术语状态统计` / `已掌握率` | 顶栏三态统计与掌握率 |
| `top.toggleAside` | `显示 / 收起右侧边栏` | 顶栏侧栏开关 |
| `tree.reload` | `刷新` | 顶栏刷新按钮 |
| `index.title` / `index.search` | `术语索引` / `搜索术语或理解…` | 左侧术语索引与搜索框 |
| `index.clearSearch` / `index.filterAria` | `清空搜索` / `按状态筛选术语` | 索引搜索清除与状态筛选 |
| `index.all` / `index.empty` / `index.noMatch` | `全部` / `还没有术语，从画布上的 ＋ 或顶部「收词」开始。` / `没有符合条件的术语` | 索引筛选与空状态 |
| `index.children` | `{n} 个子概念` | 索引卡片上的子概念计数 |
| `graph.label` / `graph.hint` | `术语树关系图` / `滚轮上下滑动 · Shift+滚轮左右 · Ctrl+滚轮缩放 · 双击空白复位` | 树图无障碍标签与手势提示 |
| `graph.empty.title` / `graph.empty.hint` | `这棵树还是空的` / `点上方「＋ 收词」手动输入，或在任意回复下点 ✎ 把新名词收进来。` | 空树引导 |
| `graph.fit` / `focus.label` / `focus.set` | `适应宽度` / `当前焦点` / `设为焦点` | 树图复位与焦点控制 |
| `note.title` / `note.placeholder` | `我的理解` / `用自己的话写下它是什么；可以边学边补。` | 详情笔记区标题与占位 |
| `note.save` / `note.saving` / `note.saved` / `note.unsaved` | `保存` / `保存中…` / `已保存` / `未保存的修改` | 显式保存按钮与草稿状态 |
| `note.focusOn` / `note.focusOff` | `⤢ 放大写` / `▾ 返回树图` | 进入/退出专注写 |
| `note.focusBanner` / `note.focusExit` | `专注写作 · 只为你和这段理解留白` / `返回工作台` | 专注写模式提示与退出 |
| `note.known` / `note.knownDone` | `已掌握` / `✓ 已掌握` | 保存并标记已掌握按钮 |
| `note.saveTip` / `note.knownTip` | `保存我的理解（Ctrl/⌘ + S）` / `保存并标记为「已掌握」（Ctrl/⌘ + Alt + S）` | 保存动作提示 |
| `note.shortcutHint` | `快捷键：Ctrl/⌘ + S 保存 · Ctrl/⌘ + Alt + S 保存并标记已掌握` | 详情按钮行下方快捷键提示 |
| `collect.title` / `collect.open` | `收词` / `＋ 收词` | 收词浮层标题与入口按钮 |
| `collect.subtitle` | `把不懂的新名词收进当前术语树` | 收词浮层副标题 |
| `collect.fromMessage` / `collect.pendingSub` | `来自这条回复 · 在正文里拖选要收的词` / `来自这条回复 · 在正文里拖选要收的词` | 待收来源说明 |
| `collect.clearPending` | `忽略这条消息` | 清除待收词与整个待收框 |
| `collect.parent` / `collect.parentPlaceholder` | `挂到` / `请选择挂到哪个节点…` | 父节点选择器标签与占位 |
| `collect.pickParent` / `collect.parentHint` | `请先选择要挂到哪个节点下（根节点也要自己选）。` / `根节点也要自己选` | 未选父节点提示 |
| `collect.root` / `collect.stagedLabel` / `collect.unstage` | `根节点` / `待收词` / `移出待收框` | 根选项与待收胶囊 |
| `collect.newTerms` / `collect.placeholder` / `collect.newTermsInput` | `新术语` / `每行一个术语，或用逗号分隔` / `手动输入新术语（每行一个，或逗号分隔）` | 手动输入区 |
| `collect.add` / `collect.adding` / `collect.added` | `添加` / `正在添加…` / `已添加 {n} 个术语` | 收词提交与结果提示 |
| `collect.cancel` / `collect.close` | `取消` / `关闭收词框` | 收词浮层关闭 |
| `selection.collect` | `收进术语树` | 选区悬浮条按钮（渲染为 `🌿 收进术语树`） |
| `picker.listLabel` / `picker.collapse` / `picker.expand` | `选择要挂到的父节点` / `折叠子节点` / `展开子节点` | 层级父节点选择器 |
| `status.draft` / `status.learning` / `status.known` | `草稿` / `学习中` / `已掌握` | 三态标签与 Toast |
| `node.source` / `node.sourceSessions` / `node.sourceQuote` / `node.sourceUnknown` | `来源原文` / `来源会话` / `来源原文` / `未记录` | 详情来源区 |
| `node.jumpTitle` / `node.children` / `node.hasNote` | `点击跳转到这条来源会话` / `{n} 个子概念` / `有理解` | 来源胶囊与节点元信息 |
| `node.addChild` / `node.delete` / `node.deleteConfirm` | `新建子概念` / `删除` / `删除这个术语？它的子概念会改挂到它的父节点下。` | 节点操作与删除确认 |
| `card.collapse` / `card.expand` / `collect.expand` | `收起` / `展开` / `展开收词栏` | 折叠控制与兼容无障碍标签 |
| `toast.noteSaved` / `toast.noteSavedLearning` / `toast.knownSaved` | `保存成功 · 我的理解已更新` / `保存成功 · 状态自动转为「学习中」` / `保存成功 · 已标记为「已掌握」` | 三类保存成功 Toast（约 4.5 秒） |
| `toast.statusSaved` / `toast.jumped` / `toast.jumpFailed` / `toast.noSession` | `保存成功 · 状态改为「{status}」` / `已跳转到来源会话：{title}` / `跳转失败：{detail}` / `这条来源没有记录会话，无法跳转。` | 状态与来源跳转提示 |
| `error.noWorkspace` / `error.load` / `error.save` / `error.conflict` | `无法定位当前会话的工作区目录。` / `读取术语树失败：{detail}` / `保存失败：{detail}` / `术语树刚在别处被修改，已刷新到最新版本，请重试。` | 工作区/加载/保存/冲突错误 |

## 数据位置

每棵术语树存在**当前工作区**里，跟着项目走、可提交进 git：

```text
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

- 写盘是**临时文件 + rename** 的原子写，不会写一半留下坏文件。Host 读入/写入会用归一化逻辑规整字段：悬空 `parentId` 置 `null`、打断父子环、未知状态归为 `draft` 等。
- 提交带 `rev` 版本号，冲突时 Host 返回 `409 TERMS_CONFLICT` + 最新文档（不写入），Client 刷新到最新版本并提示重试，**不会自动重试或合并**，需要用户看清最新内容后再次操作。真实 Host 的读取、归一化、原子写与接口格式本轮未改。
- Host 规整上限：最多 5000 个节点；`id` 128 字符、`term` 200 字符、`note` 4000 字符、`aliases` 最多 20 条（每个 200 字符）；每个节点 `sources` 最多保留 50 条，每条 `sessionId` / `messageId` / `turn` / `quote` 分别截到 200 / 200 / 64 / 500 字符。客户端向已有节点追加来源时只保留最后 20 条。整份 POST 请求体上限 2 MiB。
- 树按**工作区**保存，同一工作区的不同会话共用这一份文件；焦点、选中项、待收词与待收框、父节点选择、未保存的理解草稿、侧栏宽度、折叠/专注写状态等只在客户端内存，不写入文件，也没有实时推送。

## 安装

### 使用者：安装 GitHub Releases 里的成品包

源码仓库只保存源码、测试和构建脚本，不保存运行时生成物 `client.js`。正式发布时由 GitHub Actions 从源码构建、测试并打包，把 `dsh-terms-<版本>.tgz` 附加到仓库的 **Releases**。下载该压缩包后，在 DSH 中安装这个 `.tgz` 并启用插件即可。

### 开发者：从源码构建后本地安装

克隆仓库后先构建一次（仓库里没有 `client.js`，构建需要 Node.js 22 或更高版本）：

```powershell
npm run build:client
```

然后安装本地目录（方便改代码）：

```text
plugin_manager install_bundle → target: "<本仓库根目录>"   # 解析到包含 package.json 的目录
```

安装后到插件页启用。修改 `src/client/` 源码后要重新运行 `npm run build:client` 生成根目录的 `client.js`（不要直接改生成物）；`client.js` 更新后当前桌面端会自动热重载，若界面没有更新，刷新页面或重启应用即可。本地生成的 `client.js` 与 `dist/` 均被 `.gitignore` 忽略，不会进入 Git。

> 注意：Host 端只依赖宿主本来就有的 `webServer` 服务，不 import 任何 `@deepseek-ai/*` 包，避免 `link:`/`file:` 安装时被当成 npm 依赖去解析。客户端构建器、运行时与测试同样不依赖第三方 npm 包。

## 接口

Host 用宿主 `webServer` 在**本机回环**上起了一个接口，Client 通过唯一的业务传输模块 `data/httpTransport.cjs` 调用 `fetch`：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/dsh-terms/tree?cwd=<绝对路径>` | 读取整棵树，文件不存在返回空文档 |
| POST | `/api/dsh-terms/tree` | 提交整棵树；需回环地址 + `x-dsh-terms: 1` 请求头；`rev` 不匹配返回 409 |

POST 的请求体是 `{ cwd, doc }`，语义为**整树覆盖**：成功时 Host 把 `rev` 写成当前值 + 1、`updatedAt` 写成服务器当前时间，并返回 `{ ok: true, file, doc }`。Client 用同源相对路径调用；Host 对 POST 的实际校验是回环 `remoteAddress`（`127.0.0.1` / `::1` / `localhost`，先去 `::ffff:` 前缀）与固定请求头 `x-dsh-terms: 1`。冲突返回 `409` 且 `error.code` 为 `TERMS_CONFLICT`，其它错误码、字段限制和数据结构以 `index.js` 实现为准。

客户端的诊断上报使用独立的 `/api/dsh-terms/beacon` 通道（`beacon.cjs`），只记录诊断事件，不属于业务读写接口。

## 自测

在仓库根目录（`package.json` 所在目录）的 PowerShell 中：

```powershell
node --check index.js
npm run build:client     # 从 src/client/**/*.cjs 生成根 client.js（当前 48 个模块）
npm run check:client     # 只读校验 client.js 是否最新，不写盘
node --check client.js
npm test                 # 先由 pretest 重新构建 client.js，再跑全部 Node 测试
```

脚本一览：

| 脚本 | 实际作用 |
| --- | --- |
| `npm run build:client` | 运行 `node tools/build-client.mjs`，从 `src/client/**/*.cjs` 重新生成根目录 `client.js`；零第三方依赖。 |
| `npm run check:client` | 运行 `node tools/build-client.mjs --check`，在内存中合成并与现有产物比较，不写盘。 |
| `npm run pretest` | `npm test` 前自动运行 `node tools/build-client.mjs`，先生成/更新根目录 `client.js`；全新克隆无需手工预构建。 |
| `npm test` | 先由 `pretest` 构建产物，再运行 `node --test tests/*.test.mjs`。 |
| `npm run prepack` | `npm pack` 前自动运行 `node tools/build-client.mjs`，保证发布压缩包里的 `client.js` 来自当前源码。 |

当前共 **10 个测试文件、98 个 Node 自动测试，98/98 通过**（Host 14 个、客户端及其它 84 个），全部使用 Node 内置 `node:test`/断言，不需要安装第三方测试包：

| 测试文件 | 用例数 | 覆盖内容 |
| --- | ---: | --- |
| `tests/terms.test.mjs` | 14 | Host：文档归一化、读盘/原子写、GET/POST、权限与 409 冲突。 |
| `tests/client-modules.test.mjs` | 4 | 兼容模块 `utils`/`layout`、`store.stage` 与生成物同步。 |
| `tests/client-architecture.test.mjs` | 7 | 静态架构护栏：48 模块清单、依赖无环、纯领域、唯一业务 fetch、state/组件/入口边界、行数上限。 |
| `tests/client-theme.test.mjs` | 4 | 主题与工作台样式静态守卫：变量引用、三态语义、响应式布局约束。 |
| `tests/client-domain.test.mjs` | 6 | 纯领域规则：术语/树/状态机/笔记/收词。 |
| `tests/client-repository.test.mjs` | 5 | 传输请求、仓储归一化、409/HTTP/协议/网络错误分类。 |
| `tests/client-state.test.mjs` | 15 | reducer 与 store：并发读取、按 cwd 串行写、冲突/失败、显式保存、状态与收词。 |
| `tests/client-host.test.mjs` | 22 | 宿主桥与能力探测：工作区/会话/选区/侧栏/扩展点、缺服务与异常收敛、诊断。 |
| `tests/client-workbench.test.mjs` | 6 | v9 工作台：中英文键一致、静态文案键检查、响应式/语义样式守卫。 |
| `tests/client-ws3.test.mjs` | 15 | 显式保存生命周期参考模型、单飞写/草稿/收词快照、行数约束、性能度量与合成数据、写放大约束。 |

**验证范围与限制（请按事实理解）**：

- 自动化测试都在 Node 层完成；使用合成数据、内存 mock 宿主/传输/存储，不代表真实 DSH 桌面端交互已验收。本次文档同步复跑的是 `check:client` 与 `npm test`。
- v9 工作台整理阶段另借助项目 harness 的 **jsdom** 与**真实 Chromium 静态预览**做过辅助检查；这仍不等同真实 DSH 窗口的全面视觉、手势、输入法或宿主热重载验收。
- 改动界面、选区、快捷键、宿主接入、主题或兼容性后，仍需在真实桌面端按本地使用手册手动回归，不能仅凭自动测试通过宣称真机已验收。
- `src/client/state/lifecycle.cjs` 与 `src/client/perf/*` 当前是测试/基准用的独立模型，未接入生产 store 或界面；生产读写仍走 `state/store.cjs` 现行链路。

## 发布（GitHub Actions）

- **CI**：`.github/workflows/ci.yml` 在推送到 `main`、Pull Request 或手动触发时，用 Node.js 22 从源码构建 `client.js`，运行 `check:client` 和全部测试。
- **Release**：`.github/workflows/release.yml` 在推送 `v*` 标签时运行。它先校验标签与 `package.json` 的 `version` 一致（例如版本 `1.0.1` 对应标签 `v1.0.1`），再构建 `client.js`、运行测试、执行 `npm pack`，核对压缩包里的 `package/client.js` 与刚构建的产物哈希一致，最后用工作流自带的 `GITHUB_TOKEN` 创建 GitHub Release 并附加 `dsh-terms-<版本>.tgz`。
- **发版步骤**：把 `package.json` 的 `version` 改成 `X.Y.Z` 并提交 → `git tag vX.Y.Z` → `git push origin main vX.Y.Z`。构建产物只出现在 Actions 运行产物与 Releases 附件里，不提交到 Git 仓库；工作流失败时不会创建 Release。

## 客户端源码结构

宿主只加载插件 `package.json` 的单个 `"./client"` 脚本，因此客户端采用「**源码多模块 + 零依赖构建器合成单文件**」：

- **可维护源码**：`src/client/` 下共 **48 个 CommonJS 文件（`.cjs`）**，其中 `locales/` 的 2 个是中英文运行期词典；每个源码文件职责集中并各自 `module.exports`。
- **构建器**：`tools/build-client.mjs`，无第三方依赖，仅用 Node 内置模块；递归收集 `src/client/**/*.cjs`，用 Node 的 `vm` 做语法校验、静态检查相对 `require` 与 `react` 外部依赖，再生成根目录 `client.js`（带 `window.__ModuleLoader__.load({ id: 'dsh-terms', factory })` 包装与轻量模块运行时）。
- **生成物**：根目录 `client.js`，**自动生成、请勿手改**（当前约 263037 bytes / 48 modules），手工改动会在下次构建时被覆盖。它只存在于本地开发工作区、CI 构建环境以及 Release 压缩包中，**不纳入 Git 版本控制**；安装/发布仍只依赖这个单文件，DSH 不需要认识 `src/`。
- **Host 端**：`index.js` 保持单文件，负责 `terms.json` 读取、规整、原子写与回环 HTTP 接口；模块化只发生在客户端源码。
- **已移除旧文件**：根级（`src/client/` 下）旧 `store.cjs`、`api.cjs` 已删除，不要引用或恢复；现行 store 在 `state/store.cjs`，传输/仓储在 `data/`。
- **依赖方向**：`domain/` 是纯业务规则；`data/` 只负责传输与仓储（`httpTransport.cjs` 是唯一业务 `fetch`；`beacon.cjs` 是独立诊断例外）；`state/` 含纯 reducer、编排执行器 store，以及尚未接入生产的参考生命周期模型；`host/` 负责宿主服务探测与异常收敛；`components/` 以展示组件为主，`TermsPanel` 是唯一大型工作台容器；`CollectAction`/`SelectionCollect` 是受限的宿主动作桥；`session.cjs`/`selection.cjs` 是仍与宿主和 store 有耦合的兼容薄门面。客户端分层规则以 `src/client/` 源码与 `tests/client-architecture.test.mjs` 为准。

```text
src/client/                         48 个 .cjs
├─ index.cjs                        插件入口：注册 locale / slots / 侧栏标签等接线
├─ runtime.cjs                      唯一直接接触 React 的适配（hooks 导出）
├─ runtime/
│  └─ terms.cjs                     store 单例入口
├─ session.cjs                      兼容门面/hooks：工作区根、术语文档订阅、会话标题与跳转
├─ selection.cjs                    选区合法性兼容薄门面
├─ constants.cjs                    命名与接口常量
├─ design.cjs                       v9 工作台设计 CSS
├─ styles.cjs                       旧版样式/颜色兼容辅助
├─ layout.cjs                       纵向树图纯几何与布局
├─ utils.cjs                        兼容工具（格式化、id、路径、时间等）
├─ beacon.cjs                       独立诊断上报（非业务 fetch）
├─ locales/
│  ├─ zh.cjs                        运行期中文词典
│  └─ en.cjs                        运行期英文词典
├─ domain/                          纯业务规则：不碰 React/DOM/网络/仓储/状态/时钟随机
│  ├─ terms.cjs                     术语名规范化、解析、创建术语与来源
│  ├─ tree.cjs                      路径、祖先链、子节点、删除重挂
│  ├─ status.cjs                    三态掌握状态机
│  ├─ notes.cjs                     笔记保存/状态变更纯计划
│  └─ collection.cjs                收词暂存校验、来源去重、添加计划与上限
├─ data/                            传输与仓储
│  ├─ httpTransport.cjs             唯一业务 fetch：地址、请求头、JSON、取消信号
│  └─ termsRepository.cjs           文档归一化、HTTP/网络/协议/409 分类
├─ state/
│  ├─ workspaceReducer.cjs          每工作区纯状态迁移
│  ├─ store.cjs                     按 cwd 分桶、加载合并、提交串行与显式保存编排
│  └─ lifecycle.cjs                 显式保存/草稿/收词纯生命周期参考模型（未接入生产）
├─ perf/
│  ├─ metrics.cjs                   基准测量/统计辅助（仅测试与评估）
│  └─ estimate.cjs                  合成术语文档与写放大估算（未接入生产）
├─ host/                            宿主服务适配层（8 个文件）
│  ├─ index.cjs                     宿主适配统一出口
│  ├─ probe.cjs                     宿主结果/异常/能力探测辅助
│  ├─ workspaceBridge.cjs           工作区根解析与快照订阅
│  ├─ sessionBridge.cjs             会话标题与来源会话跳转
│  ├─ selectionBridge.cjs           回复锚点、选区校验与暂存文本
│  ├─ sidebarBridge.cjs             打开右栏标签
│  ├─ extensionBridge.cjs           扩展点注册/释放与探针
│  └─ capabilities.cjs              宿主能力汇总与诊断
└─ components/                      工作台展示与动作桥（15 个文件）
   ├─ TermsPanel.cjs                唯一大型工作台容器：布局、快捷键、选词防抖、store 编排
   ├─ OverviewBar.cjs               顶栏：三态统计、掌握率、收词、侧栏开关、刷新
   ├─ TermIndex.cjs                 术语索引：搜索、状态筛选、层级卡片
   ├─ TermGraph.cjs                 SVG 树图：焦点链、缩放/平移/复位
   ├─ CollectPopover.cjs            v9 收词浮层：待收词、手动输入、添加
   ├─ ParentPicker.cjs              层级父节点选择器
   ├─ TermDetailSection.cjs         术语详情：笔记、状态、来源、折叠与专注写
   ├─ CollectAction.cjs             助手回复「收词」宿主动作桥
   ├─ DockButton.cjs                输入框上方入口（只打开侧栏）
   ├─ SelectionCollect.cjs          聊天选区「收进术语树」动作桥
   ├─ CollectSection.cjs            历史内联收词区（保留兼容，当前工作台未引用）
   ├─ ToastFeedback.cjs             成功/通知 Toast 浮层
   ├─ Tip.cjs                       轻量悬浮提示
   ├─ Icon.cjs                      内联 SVG 图标集
   └─ PanelBoundary.cjs             面板错误边界与诊断降级
```

## 路线

路线图、工作流拆分、架构决策与阶段记录采用渐进式文档，入口见 [ROADMAP/README.md](ROADMAP/README.md)。本 README 只描述当前已落地能力、使用方式与验证边界，不把尚在参考模型或规划中的内容当作已上线功能。

## 边界

- **严格树，单父**：每个节点只有一个 `parentId`，不是多父 DAG。Host 不强制 `term` 唯一，但当前界面添加时会按名称（忽略大小写）复用已有节点：不新建，也不改它的父节点、理解或状态。Host 会把悬空的 `parentId` 置为 `null` 并打断父子环。当前界面不提供已有术语的重命名、拖拽换父或别名编辑。
- **按工作区保存**：同一工作区的不同会话共用一棵树；不按会话拆分，也没有跨工作区聚合、多设备同步或实时推送。并发写靠 `rev` 乐观校验，409 时刷新并提示重试，不合并、不自动重试。
- **不调用模型自动抽词**：不会自动从回复生成候选词或 AI 理解草稿；术语只来自划词选中或手动输入，`note` 和 `status` 由你显式维护。
- **不注入上下文**：不会把术语或理解注入模型提示词 / 对话上下文，不影响模型回答。
- **不改写回复正文、不做 inline 高亮**：入口只来自宿主提供的插槽：回复操作栏 `✎`、输入框上方 `🌿`、右栏标签、开始页引导卡片，以及选区悬浮操作条里的「收进术语树」。未实现 Markdown / Anki 导出、跨工作区视图等。
- **当前实现边界**：插件运行时、客户端和构建器均无第三方 npm 依赖；根 `client.js` 是生成物；`state/lifecycle.cjs` 和 `perf/*` 未接入生产；真实 DSH 桌面端的全面视觉与交互验收仍需人工完成。
