import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { expect, test } from "vite-plus/test";
import { dataDirectory, nothingRunning } from "../../testing/data-directory.ts";
import { listen } from "../../testing/listen.ts";
import { sandbox, startInProcess } from "../../testing/sandbox.ts";

const available = Object.values(networkInterfaces()).some((addresses) =>
  addresses?.some(({ address }) => address === "::1"),
);

test.runIf(available)(
  "Friction answers over IPv6, which browsers try first",
  async () => {
    using local = sandbox();
    await using server = await startInProcess(local.dataRoot);

    const answer = await fetch(`http://[::1]:${server.port}`);

    expect(await answer.text()).toContain("friction open");
  },
  20_000,
);

test.runIf(available)(
  "Friction doesn't start when another program would answer",
  async () => {
    using data = dataDirectory();
    await using other = createServer();
    const port = await listen(other, "::1");

    expect(await data.startupError({ port })).toContain("port is in use");

    expect(data.whatIsRunning()).toEqual(nothingRunning);
  },
  20_000,
);
