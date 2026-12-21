# Fork 技术说明（相对上游）

本仓库是 [JohnshyCY/dsh-multi-window](https://github.com/JohnshyCY/dsh-multi-window) 的非官方修改版（fork）。上游代码以 MIT 发布，原始许可全文见 [LICENSE-MIT](./LICENSE-MIT)；本 fork 的修改与新增部分由 DeepSeek Harness（AI 编程代理）在 `ZJ929-max` 的指导下生成，按 MPL-2.0 发布，见 [LICENSE](./LICENSE) 与 [AI-DISCLOSURE.md](./AI-DISCLOSURE.md)。

代码起点是上游的 `0.1.0-rc4.2`；`package.json` 的 version 沿用 `0.1.0-rc4.2`。仅在 Windows 桌面 DSH `0.3.0-rc.4` 上开发与验证。

## 兼容性修改

- 上游 `lib/index.js` 调用 `connection.authenticatedUrl()`；DSH `0.3.0-rc.4` 的 `connection` 服务不再公开该方法。本 fork 改为消费宿主公开的 `webserver/entry-url` 事件来收集已认证入口 URL，然后追加 `#…&title=<标题>` 并启动独立窗口。
- rc.4 的认证跳转可能在客户端启动前丢弃 URL hash。`lib/window-preload.js`：窗口主进程把启动 URL 中已有的目标 id 与标题通过独立的 `additionalArguments` 交给隔离的 preload，再用 `contextBridge` 暴露给客户端；客户端优先读取该对象，保留 hash 兜底。只传目标 id 与标题，不传认证 token。
- 会话定位：目标会话没出现在首批 session list 时最多等待 45 秒；锚定成功前不会因用户第一次点窗口而停止纠正；首次成功后才接受 pointerdown/keydown 让位，保持 10 秒 / 总纠偏窗口 45 秒。
- `ensureRuntime()` 每次开窗都会重写运行时目录的 `main.js` / `window-preload.js`，避免插件升级后 sidecar 继续运行旧代码。

## 专注小窗与多窗口

- `GET /api/multi-window.open` 支持 `session` / `panel` / `settings` 三种目标之一，以及 `title`、`focus=0|1`。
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

## 没有改动

- 未修改 DSH 安装文件；未增加远程访问、窗口尺寸或置顶控制。
- 未改上游的 Windows sidecar 设计、窗口错开、主题跟随、外链交给系统浏览器等既有行为。

升级 DSH 或上游版本时请先比较差异，不要直接覆盖本仓库的 `lib/`。
