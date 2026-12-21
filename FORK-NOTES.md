# Fork 技术说明（相对上游）

本仓库是 [JohnshyCY/dsh-multi-window](https://github.com/JohnshyCY/dsh-multi-window) 的非官方修改版（fork）。上游代码以 MIT 发布，原始许可全文见 [LICENSE-MIT](./LICENSE-MIT)；本 fork 的修改与新增部分由 DeepSeek Harness（AI 编程代理）在 `ZJ929-max` 的指导下生成，按 MPL-2.0 发布，见 [LICENSE](./LICENSE) 与 [AI-DISCLOSURE.md](./AI-DISCLOSURE.md)。

代码起点是上游的 `0.1.0-rc4.2`；`package.json` 的 version 沿用 `0.1.0-rc4.2`。仅在 Windows 桌面 DSH `0.3.0-rc.4` 上开发与验证。

## 兼容性修改

- 上游 `lib/index.js` 调用 `connection.authenticatedUrl()`；DSH `0.3.0-rc.4` 的 `connection` 服务不再公开该方法。本 fork 改为消费宿主公开的 `webserver/entry-url` 事件来收集已认证入口 URL，然后追加 `#…&title=<标题>` 并启动独立窗口。
- rc.4 的认证跳转可能在客户端启动前丢弃 URL hash。`lib/window-preload.js`：窗口主进程把启动 URL 中已有的目标 id 与标题通过独立的 `additionalArguments` 交给隔离的 preload，再用 `contextBridge` 暴露给客户端；客户端优先读取该对象，保留 hash 兜底。只传目标 id 与标题，不传认证 token。
- 会话定位：目标会话没出现在首批 session list 时最多等待 45 秒；锚定成功前不会因用户第一次点窗口而停止纠正；首次成功后才接受 pointerdown/keydown 让位，保持 10 秒 / 总纠偏窗口 45 秒。
- `ensureRuntime()` 每次开窗都会重写运行时目录的 `main.js` / `window-preload.js`，避免插件升级后 sidecar 继续运行旧代码。

## 专注小窗与多窗口

- `GET /api/multi-window.open` 支持 `session` / `panel` / `settings` / `env` 四种目标之一，以及 `title`、`focus=0|1`。
- `focus=1`（默认）：新窗口隐藏左侧栏、右栏与全局导航，只留目标页（会话页保留会话标题条；设置分区由 `settings.section.view` 在自有小标题条内渲染）。
- `focus=0`：原来的完整 DSH 界面多窗口；窗口 profile 与 running key 按模式分开，可与专注窗并存。
- 会话标题栏 utilities slot（`conversation.session.header.utilities`）与全局面板右上角（DOM 按钮）各有一个「多窗口」按钮，走 `focus=0`。
- 标题栏不提供专注按钮；专注入口如下。

## 专注入口

- 右键「在专注小窗中打开」（`focus=1`）：
  - 会话行：通过 DSH 自带 `contextMenus` 的 `session` target 注册；
  - 会话标题栏 `…` 菜单：`sessionHeader` target；
  - 侧栏面板、More 菜单中的面板项、设置分区、设置菜单项：通过 document 捕获阶段 contextmenu 监听识别，再调用 `ctx.contextMenus.open({kind:'multiWindowNav', …})` 复用同一个自带菜单界面。
- 会话行悬浮快捷按钮：通过 DSH 原生子槽 `sidebar.workspaces.session.row.action` 注册 `multi-window.focus-action`（order 300，排在 `…` / archive(100) / pin(200) 后面）。Tooltip 与 aria-label 为「在专注小窗中打开」，图标使用 `IconWindowOutlineRegular`，点击打开该会话的专注窗。
- 侧栏全局面板行悬浮按钮：`installPanelHoverActions` 扫描 `sidebar.panellist` 标签匹配的 `nav button`，向其 `.panelEntry` 插入 `.dsh-mw-panel-focus-action`（内联窗口 SVG、原生 `title`「在专注小窗中打开」）。
  - 无 unpin 按钮的行（固定项如「插件」）：按钮在最右 28px 位，行右内边距 38px；
  - 有 unpin 按钮的行：按钮在 unpin 左侧，行右内边距 66px；
  - 侧栏收起为 rail 时由 `ResizeObserver` 打上 `data-dsh-mw-panel-rail` 并隐藏按钮；
  - 「更多」是菜单不是页面，不添加。

## 独立环境小窗（L3）

- 会话面板「环境」由 `@deepseek-ai/dsh-client-ui-session-panel` 渲染，是 Chat 视图内的会话级 aside（`<aside id="dsh-session-panel-<sessionId>" data-session-panel="docked">`），不是全局面板，也没有路由 id。它仅在 `[data-session-panel-probe]` 报告有停靠空间、且该专注窗 profile 内 `dsh.sessionPanel.pinned` 为真时挂载。
- `GET /api/multi-window.open?env=<sessionId>` 新增 `env` 目标：host 始终按专注模式处理，窗口键 `env:<sessionId>`、profile 键 `env:<sessionId>`（与 `focus:` 和完整多窗口分开）；hash 写成 `dsh-window=<sessionId>&dsh-env=1&dsh-focus=1&title=…`。`window-main.js` 为 `dsh-env` 窗口使用 392×760、最小 320×320，并走独立的 `env:` 错位种子；仍是普通顶层 BrowserWindow，无父窗口、不置顶。
- `window-preload.js` 把 `env` 布尔值并入 `dshMultiWindowAnchor`，并在 html 上打 `data-dsh-multi-window-env`；客户端 `readAnchor()` 读取 preload 或 hash 的 `dsh-env`。
- 客户端 `installEnvWindow(anchor)`：
  1. 用 `data-dsh-multi-window-env` 对应的 CSS 把 `[data-session-panel-probe]` 固定为 1×1（仍可被 ResizeObserver 看到），让面板在窄窗口里也判定为可停靠；若该独立 profile 曾存过 `pinned=false`，仅在目标会话显示时点一次原生 `[data-session-panel-toggle]` 重新打开。
  2. 找到目标 `dsh-session-panel-<sessionId>` 后，沿其祖先链向上（到 body 之前）隐藏除面板路径、`[data-shell-overlay]`、探针之外的所有兄弟节点（`data-dsh-mw-env-hidden`）。菜单元/提示/对话框位于 overlay 或 body portal，保留不动。
  3. CSS 把 `[data-session-panel]` 固定铺满窗口（`position:fixed; inset:0; width:100vw; height:100vh; overflow-y:auto`），隐藏右下实验性诊断按钮。
  4. `installFocusShell` 仍负责隐藏全局侧栏；`followAnchor` 负责选中目标会话。环境窗不注入 L2 工具条，也不装面板/会话行入口按钮。
- 入口：
  - 对话专注窗标题条：`installConversationL2` 注入的「环境」按钮（`data-running` 来自原生 `[data-session-panel-toggle][data-running]`，显示小圆点），点击 `openEnv(sessionId, title)` → `env` 目标。
  - 任意窗口的环境面板空白/标题区右键：window 冒泡阶段 contextmenu 监听；若事件未被原生处理（`defaultPrevented=false`）且在 `[data-session-panel]` 内，调用 `ctx.contextMenus.open({kind:'multiWindowEnv', value:{sessionId,displayTitle}})` → 注册的 `multi-window.env` 菜单项「在独立小窗中打开环境」。面板行自己的原生右键菜单优先，不覆盖。
  - 专注窗 `⋯` 菜单中也有「在独立小窗中打开环境」。

## 对话专注窗 L2 精简

- `installConversationL2(ctx, t, anchor, openFocus, openEnv)` 仅在 `anchor.focus && !anchor.env && anchor.session !== ""` 时安装，只作用于目标会话已显示的专注窗。
- 关闭停靠环境：找到原生 `[data-session-panel-toggle]`，若 `aria-expanded="true"` 就点一次；这只改该专注窗独立 profile（`focus:session-…`）的停靠偏好，**不写主窗口/完整多窗口的 profile**。清理时若曾由本插件关闭则点回去，方便热重载/停用回退。
- 头部收起：CSS 在 `data-dsh-multi-window-conversation-l2` 下隐藏 `[data-slot="conversation.session.header.actions"]`、`[data-slot="conversation.session.header.utilities"]`；DOM 标记 `[data-context-menu-trigger]`、`[data-sidebar-right-expand]`、`viewsMore` 与对话标签栏的共同父级。原按钮仍挂载，供 `⋯` 菜单调用原生 `.click()`。
- 注入工具条 `header > .dsh-mw-l2-bar`：「环境」按钮、`⋯` 按钮（`aria-haspopup=menu`、`aria-expanded`）。菜单 `.dsh-mw-l2-menu` 动态构建：
  - 视图：对话 / 轨迹 / 统计（显示当前活跃项 ✓，点击对应原生 tab 按钮）；
  - 工具：撤销 / 重做 / 创建快照 / 快照管理…（初始按原生 disabled 状态；点击 `[data-undo-header]` 内对应按钮）、切换模式…（点 `[data-slot=…actions]` 内带 title 的非 button 模式标签）；
  - 窗口：在独立小窗中打开环境、在完整多窗口中打开（`openFocus(..., {full:true})`）、会话操作…（用 `ctx.contextMenus.open({kind:'session', value:{sessionId, displayTitle}})` 打开 DSH 原生会话菜单）。
  - 点击外部或 Esc 关闭；按钮/菜单用 DSH 主题变量适配明暗。
- 底部诊断：标记 `[data-composer-dock]`、`[data-composer-stat]` 为隐藏（tok/s、缓存命中、上下文百分比等一起收掉）；隐藏 `button[aria-label*="NodeJS"]` / `Host CPU` 的实验性诊断浮标（20 徽标）。
- 原生菜单栏：`window-main.js` 为所有 `dsh-focus=1` 窗口传 `autoHideMenuBar: true`，在建窗后调用 `setAutoHideMenuBar(true)` + `setMenuBarVisibility(false)`；按 Alt 可临时显示。完整多窗口保持原样。
- 观察到的 DOM 版本：DSH `0.3.0-rc.4` 的 `[data-conversation-session]`、`header[data-window-drag]`、`data-session-panel-toggle`、`data-composer-dock` 等；升级后需重新核对。

## 没有改动

- 未修改 DSH 安装文件；未增加远程访问或置顶控制。
- 未改上游的 Windows sidecar 设计、窗口错开、主题跟随、外链交给系统浏览器等既有行为。

升级 DSH 或上游版本时请先比较差异，不要直接覆盖本仓库的 `lib/`。
