# dsh-multi-window（专注小窗 fork）

> 中文 | [English](./README.en.md)

**这是 [JohnshyCY/dsh-multi-window](https://github.com/JohnshyCY/dsh-multi-window) 的非官方修改版（fork），不是上游官方版本。**

> **AI 生成声明**：本仓库的修改与新增部分由 **DeepSeek Harness（AI 编程代理，模型 deepseek-flash）**在 `ZJ929-max` 的指导下生成；人类提出需求、选定许可证并批准发布。上游原始代码的版权仍归原作者（MIT，见 [LICENSE-MIT](./LICENSE-MIT)）；本仓库修改与新增部分按 [MPL-2.0](./LICENSE) 开源。具体范围、已验证与未验证内容见 [AI-DISCLOSURE.md](./AI-DISCLOSURE.md)。

## 这个 fork 做了什么

上游插件把一个会话放进完整的 DSH 多窗口。本 fork 在此基础上增加了**专注小窗**：

- **专注小窗**：只显示目标内容的单页界面和一条小标题栏，隐藏左侧栏、右侧栏和全局导航；不额外缩小窗口、不置顶。
  - 会话：显示当前会话和会话标题条；
  - 全局面板：显示面板本身（如插件、自动化任务、代码评审、快照管理）；
  - 设置分区：在小标题条内直接渲染该分区（`settings.section.view`）。
- **完整多窗口保留**：标题栏「多窗口」/ 全局面板右上角「多窗口」按钮走 `focus=0`，打开原来的完整 DSH 界面多窗口。
- **专注小窗入口**：
  - 右键「在专注小窗中打开」：会话行、会话标题栏 `…` 菜单、侧栏全局面板、更多菜单里的面板项、设置分区与设置入口。优先走 DSH 自带 `contextMenus`；没有原生触发器的入口由插件补充同一菜单；
  - 会话行：鼠标悬停时本来会出现的快捷按钮（`…` / 归档 / 固定）列表末尾，新增一个小窗口图标；
  - 侧栏全局面板行：鼠标悬停出现的按钮列表里，新增一个小窗口图标（有取消固定按钮的行排在其左边，「插件」这类固定项靠最右）。
- **兼容性处理**：适配 DSH `0.3.0-rc.4` 的认证入口 URL 获取方式；用 preload 传入锚点；会话定位带 45 秒有界纠偏；每次开窗前重写 sidecar 的 `main.js` / `window-preload.js`。
- **参数与窗口键**：`/api/multi-window.open` 接受 `session` / `panel` / `settings` 之一，可选 `title` 与 `focus=0|1`；专注窗与完整多窗口的窗口 profile、运行中记录分开，可并存。hash 里带 `dsh-focus=1` 才进入专注模式。
- 详细技术变更记录见 [FORK-NOTES.md](./FORK-NOTES.md)。

## 安装

要求：Windows 桌面版 DSH（已在 `0.3.0-rc.4` 上开发）；本 fork **没有发布到插件市场或 npm**。由于包名与上游相同，安装前请先移除已安装的上游 `dsh-multi-window`，二者不要同时启用。

```powershell
git clone https://github.com/ZJ929-max/dsh-multi-window.git
cd dsh-multi-window
.\scripts\install.ps1 -DryRun   # 只打印安装计划
.\scripts\install.ps1           # 安装到 desktop profile
```

安装后重启 DSH 桌面应用。脚本说明见 [FORK-NOTES.md](./FORK-NOTES.md) 与仓库内 [scripts/install.ps1](./scripts/install.ps1)。上游 README 中提到的插件市场安装方式安装的是**上游版**，不是本 fork。

## 使用

1. 在任意会话页，点标题栏的 **「多窗口」** → 打开完整 DSH 多窗口。要打开专注窗，用下面的悬浮按钮或右键入口。
2. 把鼠标移到左侧会话行上 → 在原有悬浮快捷按钮末尾点小窗口图标，直接用专注小窗打开该会话。
3. 把鼠标移到侧栏全局面板行（插件、自动化任务、代码评审、快照管理）上 → 点右侧的小窗口图标，用专注小窗打开对应面板。
4. 右键会话行、会话标题栏 `…`、侧栏面板、更多菜单中的面板项或设置分区 → 选「在专注小窗中打开」。
5. 同一目标重复触发会复用已有窗口（按模式分别复用）；关闭专注窗不影响主窗口。

「更多」按钮本身是菜单而不是页面，不提供单独按钮；菜单里的面板项目前通过右键进入专注小窗。设置分区目前通过右键进入专注小窗。

## 已知限制

- 本 fork 主要在 Windows 桌面 DSH `0.3.0-rc.4` 上开发和手工验证，其他平台/版本未验证；DSH 升级后，依赖的 slot、DOM 结构与认证入口可能变化。
- 侧栏面板行没有上游原生 slot，插件通过 DOM 增强插入悬浮按钮；「更多」菜单项、设置分区没有悬浮按钮。
- 专注小窗只隐藏外壳导航，不改变窗口尺寸或置顶状态。
- 上游原始功能与许可信息以其仓库为准：<https://github.com/JohnshyCY/dsh-multi-window>。

## 许可证与署名

- 上游原始代码：[JohnshyCY/dsh-multi-window](https://github.com/JohnshyCY/dsh-multi-window)，Copyright (c) 2026 dsh-multi-window contributors，**MIT**；原始许可全文保存在 [LICENSE-MIT](./LICENSE-MIT)。
- 本 fork 的修改与新增部分：**Mozilla Public License 2.0（MPL-2.0）**，全文见 [LICENSE](./LICENSE)。
- MIT 允许再许可与分发衍生作品；本仓库保留上游版权与 MIT 许可声明，同时以 MPL-2.0 提供本 fork 的修改与新增部分。若你需要仅按 MIT 使用上游原始代码，LICENSE-MIT 仍然有效。
- 本项目与 DeepSeek、JohnshyCY 均无从属关系；「DeepSeek Harness 生成」指 AI 编程代理参与生成，不代表任何官方背书。

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
