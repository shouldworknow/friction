import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { nonceHeader } from "../nonce.ts";
import { Broken, Missing, Opening } from "./situations.tsx";
// oxlint-disable-next-line import/no-cycle -- The generated file imports this one for its types alone.
import { routeTree } from "./routeTree.gen.ts";

/** Marks the scripts that this response may run. */
const nonce = createIsomorphicFn()
  .server(() => getRequestHeader(nonceHeader))
  .client(() => undefined);

export function getRouter() {
  const queryClient = new QueryClient({
    // Friction can run on this machine, where being offline changes nothing.
    defaultOptions: {
      queries: { staleTime: 5000, retry: false, networkMode: "always" },
      mutations: { networkMode: "always" },
    },
  });
  const scripts = nonce();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultErrorComponent: Broken,
    defaultNotFoundComponent: Missing,
    defaultPendingComponent: Opening,
    ...(scripts !== undefined && { ssr: { nonce: scripts } }),
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
