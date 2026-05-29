# 示例：Todo SPA（frontend-team-dev 的实战试跑产物）

这个目录里的所有文件，都是 **`frontend-team-dev` skill 实际跑一遍的产物**——在 Claude Code 主会话里真正 `TeamCreate` 组队、spawn `dev` / `qa` 两个成员，用下面这个需求走完整条「开发 → 测试 → 修复 → 通过」流水线后留下的东西。它既是 demo，也是这个 skill「能跑通」的证据。

## 需求

> 做一个待办事项的网页应用，要能**添加**、**删除**、**标记完成**、**按状态筛选**，并且**刷新后数据还在**。

team-lead 把它拆成了 5 个可独立交付的功能：

| 功能 | 说明 | 测试脚本 |
| --- | --- | --- |
| F1 | 骨架 + 添加待办（含 XSS 文本转义） | `qa/f1.test.mjs`、`qa/f1-extra.test.mjs` |
| F2 | 标记完成 / 取消完成 | `qa/f2.test.mjs`、`qa/f2-extra.test.mjs` |
| F3 | 删除待办 | `qa/f3.test.mjs`、`qa/f3-extra.test.mjs` |
| F4 | 三视图筛选（全部 / 未完成 / 已完成）+ 计数 | `qa/f4.test.mjs` |
| F5 | localStorage 持久化（容错读取） | `qa/f5.test.mjs` |
| 回归 | 5 功能叠加的端到端主流程、无串扰 | `qa/regression.test.mjs` |

**结果**：全程 208 条断言通过、1 次打回修复（F5 交接时 owner 没改、team-lead 介入理顺后闭合）、零返工。

## 试一下这个应用

应用是**纯原生、零依赖**的——直接用浏览器打开即可，不用安装、不用构建：

```bash
# 直接双击 index.html，或
open examples/todo-app/index.html        # macOS
start examples/todo-app/index.html       # Windows
```

- `index.html` / `styles.css` / `app.js` —— 全部交付物；
- `app.js` 状态集中管理、基于状态重绘，事件委托处理增删改，`textContent` 渲染防 XSS，启动时对 localStorage 做形状校验容错。

## 关于 qa/ 里的测试

`qa/*.test.mjs` 是测试成员写的 **Playwright** 脚本，通过 `file://` 加载 `index.html`、驱动 chromium 做交互断言并截图。每个功能两手检验：**自动化断言 + 浏览器视觉验证**（截图在 `qa/screenshots/`，共 19 张）。

> ⚠️ **环境相关**：这些脚本是在作者的 Windows 环境里跑出来的，`import` 直接指向了**全局 Playwright** 的绝对路径
> （`file:///C:/Program%20Files/nodejs/node_modules/playwright/index.mjs`）。它们是**真实产物**、原样保留未做改写。
> 想在你自己机器上重跑，需要：
> 1. 装好 Playwright 及 chromium：`npm i -g playwright && npx playwright install chromium`；
> 2. 把脚本里那行 `import { chromium } from 'file:///...'` 改成你环境里的 Playwright 路径（或装成本地依赖后改为 `from 'playwright'`）；
> 3. `node qa/f1.test.mjs`（其余同理）。
>
> 如果只是想看效果，直接打开 `index.html` 体验、翻 `qa/screenshots/` 看验证截图即可，无需重跑。

## 这个示例对应 skill 的哪些理念

- **功能级反馈闭环**：每个功能（F1~F5）写完立刻测、立刻修，而非最后统一测；
- **双重测试**：每个功能都有自动化断言 + 视觉截图两手检验（见 `references/testing.md`）；
- **team-lead 调度**：F5 那次「发了交接消息却没改任务 owner」导致流水线短暂卡顿，由 team-lead 介入理顺——这正是 `SKILL.md` 里「盯紧交接的两步」那条经验的来源。
