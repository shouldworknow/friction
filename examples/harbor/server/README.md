# Harbor MCP server

Harbor is the local project management MCP server for Friction’s [cycle planning experiment](../../../docs/product/prototype.md).

After [setting up the checkout](../../../docs/engineering/development.md#set-up-a-checkout), configure an MCP client to launch the server over stdio from the repository root.

```sh
node examples/harbor/server/src/stdio.ts
```

Start a fresh process for each Run. Give the agent the [planning request](../scenarios/cycle-planning.md) and access to Harbor. Keep source code, tests and evaluation materials outside its context.

Use `list_cycles` in the same session to inspect the draft before stopping the server. All changes live in memory.

For automated Runs, call [`createHarbor()`](src/server.ts) once per Run and keep `snapshot()` private to the harness. The [server tests](src/server.test.ts) show how to inspect the resulting state independently of the agent’s summary.
