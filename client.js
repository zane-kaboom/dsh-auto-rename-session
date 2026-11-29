window.__ModuleLoader__.load({
  id: "@local/auto-rename-session",
  factory(require) {
    return {
      inject: ["contextMenus", "remote"],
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
                  await ctx.remote.commands.execute(
                    target.sessionId,
                    "/rename-session",
                    [],
                    controller.signal
                  );
                }
              }
            ];
          }
        });
      }
    };
  }
});
