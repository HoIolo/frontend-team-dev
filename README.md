# frontend-team-dev

> 一个 [Claude Code](https://docs.claude.com/en/docs/claude-code) **Skill**：用「敏捷协作团队」的方式做前端开发——把需求拆成一个个可独立交付的功能，组建一个由**开发 / 测试**角色组成的 agent 团队，让每个功能各自走「**开发 → 测试 → 修复 → 通过**」的快速反馈闭环，功能之间并行推进。

它基于 Claude Code 的 **Team 机制**（`TeamCreate` / 多 agent / `SendMessage` / 共享任务列表）：你（主对话的 agent）担任 **team-lead**，负责拆需求、组队、调度流水线、与用户沟通、最终把关；开发与测试由你 spawn 出来的常驻成员承担。

## 为什么这样做

常见做法是「先把所有功能写完，最后统一测试」——缺陷集中在最后才暴露，此时改动面已经很大，定位和返工成本都高。本 skill 反其道而行，每一步都服务三个目标：

- **闭环快**——功能刚写完、实现细节还热乎的时候就测试，问题立刻发现、立刻修复。
- **能并行**——功能 A 在被测试时，功能 B 的开发同时进行，成员不互相空等。
- **不丢上下文**——开发成员常驻：它写的功能它最清楚，复测打回来凭记忆就能快速定位。
- **独立视角**——专职测试成员以「使用者 / 找茬者」的视角检验，比开发者自测更易发现盲区。

## 何时会用到

**适合**：有一定规模、值得拆分协作的前端任务——多个页面或组件、一个完整交互模块、一个小型 web app，或明确希望「边开发边测试 / 团队协作 / feature by feature 交付」的需求。框架无关，React / Vue / Svelte / 原生皆可。

**不必动用**：改一处样式 / 文案、修一个明确的小 bug、解释某个概念、或做后端 / 脚本 / 数据库类工作——直接做即可，组队的开销得不偿失。

## 安装

把本仓库直接 clone 进 Claude Code 的 skills 目录即可：

```bash
# SSH
git clone git@github.com:HoIolo/frontend-team-dev.git ~/.claude/skills/frontend-team-dev
# 或 HTTPS
git clone https://github.com/HoIolo/frontend-team-dev.git ~/.claude/skills/frontend-team-dev
```

> Windows 下 `~` 即 `C:\Users\<你>\`。也可以下载本仓库后手动放到 `~/.claude/skills/frontend-team-dev/`。

## 用法

装好后**无需手动调用**——只要你给出一个稍有规模的前端需求（或明确说「用团队的方式 / 边开发边测试」），Claude Code 会自动触发本 skill。也可以显式 `/frontend-team-dev` 调用。

随后 team-lead 会：①和你确认**功能清单 + 验收标准** → ②`TeamCreate` 组队、spawn `dev` / `qa` → ③对每个功能跑「开发→测试→修复→通过」闭环、功能间并行 → ④整体回归后向你汇报并清理团队。

> **降级模式**：若当前环境拿不到 Team 工具（例如本 skill 在某个 subagent 内被触发，而 subagent 通常不能再 spawn 子 agent），skill 会自动降级——由一个 agent 依次扮演 dev / qa 串行走完同样的闭环。失去的只是「并行」与「成员间真实通信」，功能级反馈闭环、双重测试、发现问题即修复**全部保留**。

## 仓库结构

```
frontend-team-dev/
├── SKILL.md                  # skill 主文件（含触发描述与完整工作流程）
├── references/
│   ├── roles.md              # team-lead / dev / qa 三个角色的职责与 spawn 时的 prompt 写法
│   └── testing.md            # 自动化测试 + 浏览器视觉验证的做法、缺陷报告与结论格式
└── examples/
    └── todo-app/             # 实战试跑产物（见下）
```

## 实战验证

这个 skill 不是纸上谈兵——它被**实际跑过一遍**：在主会话里真正 `TeamCreate` + spawn `dev`/`qa`，用一个 Todo SPA 需求走完整条流水线。结果在 [`examples/todo-app/`](examples/todo-app/)：

- **5 个功能**（添加 / 完成切换 / 删除 / 筛选与计数 / localStorage 持久化）各自走完「开发→测试→通过」闭环，功能间并行推进；
- 全程 **208 条断言**通过、**1 次**打回修复（team-lead 介入理顺交接后闭合）、**零返工**；
- 交付物是一份纯原生、状态集中管理、带 XSS 防护与容错持久化的 SPA；
- `examples/todo-app/qa/` 下有 9 个 Playwright 测试脚本 + `screenshots/` 里 19 张视觉验证截图，对应 skill 强调的「自动化测试 + 浏览器视觉验证」两手检验。

详见 [`examples/todo-app/README.md`](examples/todo-app/README.md)。

## 环境要求

- [Claude Code](https://docs.claude.com/en/docs/claude-code)；
- **团队模式**需要当前会话能用 Team 工具（`TeamCreate` / 带 `team_name` 的 `Agent` / `SendMessage` / `TaskCreate`）——在主会话中通常可用；拿不到时自动走降级模式，仍可完成任务。

## License

[MIT](LICENSE)
