# @local/auto-rename-session

一个 DeepSeek Harness（DSH）插件，提供两项能力：

1. **每次发送前自动重命名会话**
   - 在提示词中注入指令，要求模型整理用户最近 N 条发送的信息，总结会话主题与任务。
   - 会话名称的自动生成由 DSH 官方的会话标题能力完成：本插件**不注册自己的标题 provider**，而是复用 profile 中已启用的 `@deepseek-ai/dsh-experimental-session-titles-bundle` 提供的 `optional-session-title-all-prompts` provider，在每次用户发送时用最近用户消息生成简洁、准确的会话名称。
   - 会话名称会同步显示在会话头部，并在模型回复开头以“当前会话名称：xxx”的格式输出。

2. **会话右键菜单“执行重命名”按钮**
   - 在会话右键弹出菜单中新增“执行重命名”项。
   - 点击后通过 `ctx.remote.commands.execute` 调用宿主命令 `rename-session`，由宿主调用 `ctx.sessionTitle.refresh`，用最近用户消息重新生成会话名称。

## 文件结构

```
auto-rename-session/
├── package.json        # 插件清单（bundle patch + client 声明）
├── cordis.patch.yml    # 宿主侧 bundle 插入补丁
├── index.js            # 宿主侧：提示词注入、rename-session 命令注册
├── client.js           # 客户端：会话右键菜单注册
└── README.md
```

## 配置

插件配置写在 `cordis.patch.yml` 中，可调字段如下：

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `messageCount` | number | `5` | 提示词中要求整理的用户消息条数（1–50） |
| `injectPrompt` | boolean | `true` | 是否注入整理消息的提示词 |

标题模型的 `targetWords`、`targetCjkCharacters`、`maxInputBytes`、`maxOutputTokens`、`timeoutMs`、`provider`、`model` 等参数由官方会话标题 bundle 的配置控制，不在本插件内调整。

## 依赖

- 宿主侧：不直接 import 任何 `@deepseek-ai/*` 包，通过 `ctx.systemPrompt`、`ctx.commands`、`ctx.sessionTitle` 三个服务工作。
- 客户端：`@deepseek-ai/dsh-client-ui-context-menu`（右键菜单）、`@deepseek-ai/dsh-api-remotes`（远程命令调用）。
- 自动重命名能力依赖 profile 启用 `@deepseek-ai/dsh-experimental-session-titles-bundle`。

## 安装

将本目录作为本地包加入 profile，并在 profile 的 `cordis.patch.yml` 中插入 bundle。具体方式见 DeepSeek Harness 的插件管理文档（`dsh plugin install` 或 profile `package.json` 的 `dependencies` + `bundles`）。

```yaml
# cordis.patch.yml
- insert:
    - id: auto-rename-session
      name: '@local/auto-rename-session'
      config:
        messageCount: 5
        injectPrompt: true
```
