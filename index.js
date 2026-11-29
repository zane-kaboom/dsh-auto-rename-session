const name = "auto-rename-session";
const inject = ["sessionTitle", "systemPrompt", "commands"];

function normalizeMessageCount(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count <= 0 || count > 50) {
    return 5;
  }
  return count;
}

function promptText(messageCount) {
  return [
    `【会话自动重命名】在每次回复前，请先整理用户最近至多 ${messageCount} 条发送的信息（若当前会话的用户消息不足 ${messageCount} 条，则整理全部已有的用户消息），总结当前会话的主题与任务。`,
    "据此为当前会话生成一个简洁、准确的重命名名称（不超过 20 个字，使用与用户相同的语言，不要使用引号、Markdown 或任何前缀）。",
    "在回复的最开头，以“当前会话名称：xxx”的格式单独一行输出该名称，随后再正常回答用户的问题。"
  ].join("\n");
}

function apply(ctx, config = {}) {
  const messageCount = normalizeMessageCount(config.messageCount);

  if (config.injectPrompt !== false) {
    ctx.systemPrompt.section({
      name: "auto-rename-session",
      order: 500,
      text: promptText(messageCount)
    });
  }

  ctx.commands.register({
    name: "rename-session",
    description: "根据最近用户消息重新命名当前会话",
    handler: async (invocation) => {
      const session = invocation.agent.session;
      const title = await ctx.sessionTitle.refresh(session, invocation.signal);
      if (!title) {
        return { kind: "error", text: "未能生成新的会话名称" };
      }
      return { kind: "success", text: `会话已重命名为：${title}` };
    }
  });
}

export { apply, inject, name };
