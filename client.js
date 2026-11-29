window.__ModuleLoader__.load({
  id: "@local/auto-rename-session",
  factory(require) {
    return {
      inject: ["contextMenus", "remote", "remote.commands"],
      apply(ctx) {
        ctx.contextMenus.register({
          id: "auto-rename-session",
          target: "session",
          order: 100,
          resolve: (target) => {
            return [
              {
                id: "rename-session",
                label: "执行重命名",
                run: async () => {
                  const controller = new AbortController();
                  try {
                    const result = await ctx.remote.commands.execute(
                      target.sessionId,
                      "/rename-session",
                      [],
                      controller.signal
                    );
                    if (!result || !result.result) {
                      ctx.contextMenus.notify("操作失败：命令未返回结果", false);
                      return;
                    }
                    if (result.result.kind === "error") {
                      ctx.contextMenus.notify(result.result.text, false);
                      return;
                    }
                    ctx.contextMenus.notify(result.result.text || "会话已重命名", true);
                  } catch (error) {
                    const reason = error instanceof Error ? error.message : String(error);
                    ctx.contextMenus.notify(`操作失败：${reason}`, false);
                  }
                }
              }
            ];
          }
        });
      }
    };
  }
});
