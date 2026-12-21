import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { Breadcrumbs } from "../breadcrumbs/Breadcrumbs.tsx";
import { Text } from "../text/Text.tsx";
import { Link, LinkProvider } from "./Link.tsx";

const meta = {
  title: "Components/Link",
  component: Link,
  tags: ["draft"],
} satisfies Meta<typeof Link>;

export default meta;

const navigate = fn();

/**
 * Records whether the browser would follow each click on a link itself, then
 * stops it, so the story stays where it is.
 */
async function recordingClicks(play: (browserFollowed: boolean[]) => Promise<void>) {
  const browserFollowed: boolean[] = [];
  // On the document, so it runs after the application's own handlers.
  const record = (event: Event) => {
    browserFollowed.push(!event.defaultPrevented);
    event.preventDefault();
  };
  document.addEventListener("click", record);
  navigate.mockClear();
  try {
    await play(browserFollowed);
  } finally {
    document.removeEventListener("click", record);
  }
}

/**
 * A link within text. Within the application, its router follows it without
 * reloading the page. Opening it in a new tab, moving within the page, or
 * leaving Friction, which opens a new tab and says so, are left to the browser.
 */
export const WithinText: StoryObj = {
  render: () => (
    <LinkProvider navigate={navigate}>
      <Text as="p" variant="supporting">
        It recurs in <Link href="/findings/2">another Finding</Link>, cites{" "}
        <Link href="#step-14">Step 14</Link> and follows the{" "}
        <Link href="https://docs.example.com/runs" external>
          guide to Runs
        </Link>
        .
      </Text>
    </LinkProvider>
  ),
  play: async ({ canvas, userEvent }) =>
    recordingClicks(async (browserFollowed) => {
      const finding = canvas.getByRole("link", { name: "another Finding" });
      await userEvent.click(finding);
      await expect(navigate).toHaveBeenCalledExactlyOnceWith("/findings/2");

      await userEvent.keyboard("{Control>}");
      await userEvent.click(finding);
      await userEvent.keyboard("{/Control}");
      await userEvent.click(canvas.getByRole("link", { name: "Step 14" }));
      const external = canvas.getByRole("link", { name: "guide to Runs (opens in a new tab)" });
      await expect(external).toHaveAttribute("target", "_blank");
      await userEvent.click(external);

      await expect(navigate).toHaveBeenCalledOnce();
      await expect(browserFollowed).toEqual([false, true, true, true]);
    }),
};

/** Without a router, as in a static page, the browser follows every link. */
export const WithoutARouter: StoryObj = {
  render: () => <Link href="/findings/2">Another Finding</Link>,
  play: async ({ canvas, userEvent }) =>
    recordingClicks(async (browserFollowed) => {
      await userEvent.click(canvas.getByRole("link", { name: "Another Finding" }));
      await expect(browserFollowed).toEqual([true]);
    }),
};

/** Links throughout the design system, such as breadcrumbs, go through the router too. */
export const ThroughoutTheSystem: StoryObj = {
  render: () => (
    <LinkProvider navigate={navigate}>
      <Breadcrumbs
        trail={[{ label: "Checkout timeouts", href: "/investigations/checkout" }]}
        current="Agents plan against an end date the server quietly changed"
      />
    </LinkProvider>
  ),
  play: async ({ canvas, userEvent }) =>
    recordingClicks(async (browserFollowed) => {
      await userEvent.click(canvas.getByRole("link", { name: "Checkout timeouts" }));
      await expect(navigate).toHaveBeenCalledExactlyOnceWith("/investigations/checkout");
      await expect(browserFollowed).toEqual([false]);
    }),
};
