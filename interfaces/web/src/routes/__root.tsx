import "@friction/design-system/fonts";
import styles from "@friction/design-system/styles.css?url";
import { LinkProvider } from "@friction/design-system";
import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useRouter,
} from "@tanstack/react-router";
import { useCallback } from "react";
import { useFocusOnArrival } from "../arrival.ts";
import { NewsProvider } from "../news.tsx";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width" },
      { title: "Friction" },
    ],
    links: [{ rel: "stylesheet", href: styles }],
  }),
  component: Root,
});

function Root() {
  const { history } = useRouter();
  const navigate = useCallback(
    (path: string) => {
      history.push(path);
      return true;
    },
    [history],
  );
  useFocusOnArrival();
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <LinkProvider navigate={navigate}>
          <NewsProvider>
            <Outlet />
          </NewsProvider>
        </LinkProvider>
        <Scripts />
      </body>
    </html>
  );
}
