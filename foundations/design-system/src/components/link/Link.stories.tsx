import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen } from "storybook/test";

import { Breadcrumbs } from "../breadcrumbs/Breadcrumbs.tsx";
import { conceptIcons } from "../icon/concepts.ts";
import { Menu } from "../menu/Menu.tsx";
import { Navigation } from "../navigation/Navigation.tsx";
import { Table } from "../table/Table.tsx";
import { Text } from "../text/Text.tsx";
import { Link, LinkProvider, type Navigate } from "./Link.tsx";
import { present } from "../testing.ts";

const meta = {
  title: "Components/Navigation/Link",
  component: Link,
  subcomponents: { LinkProvider },
} satisfies Meta<typeof Link>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: { href: "https://docs.example.com/runs", children: "Guide to runs", external: true },
};

const navigate = fn<Navigate>();

/**
 * Records whether the browser would follow each click on a link itself, then
 * stops it, so the story stays where it is.
 */
async function recordingClicks(play: (browserFollowed: boolean[]) => Promise<void>) {
  const browserFollowed: boolean[] = [];
  // On the document, so it runs after the application's own handlers.
  const record = (event: Event) => {
    if (!(event.target instanceof Element && event.target.closest("a"))) return;
    browserFollowed.push(!event.defaultPrevented);
    event.preventDefault();
  };
  document.addEventListener("click", record);
  navigate.mockReset();
  try {
    await play(browserFollowed);
  } finally {
    document.removeEventListener("click", record);
  }
}

/**
 * A link within text. Within the application, its router follows it without
 * reloading the page, given the path the browser would load. Opening it in a
 * new tab, moving within the page, or leaving Friction, which an external
 * link does in a new tab and says so, are left to the browser.
 */
export const WithinText: StoryObj = {
  name: "Within text",
  render: () => (
    <LinkProvider navigate={navigate}>
      <Text as="p" variant="supporting">
        It recurs in <Link href="/findings/2">another finding</Link> and{" "}
        <Link href="?run=3">run 3</Link>, cites <Link href="#step-14">step 14</Link>, has a{" "}
        <Link href="#">summary</Link>, links to <Link href="https://example.com/">a site</Link> and
        follows the{" "}
        <Link href="https://docs.example.com/runs" external>
          guide to runs
        </Link>
        .
      </Text>
    </LinkProvider>
  ),
  play: async ({ canvas, userEvent }) =>
    recordingClicks(async (browserFollowed) => {
      const finding = canvas.getByRole("link", { name: "another finding" });
      await userEvent.click(finding);
      await expect(navigate).toHaveBeenLastCalledWith("/findings/2");
      // Relative to the page, as the browser would resolve it.
      await userEvent.click(canvas.getByRole("link", { name: "run 3" }));
      await expect(navigate).toHaveBeenLastCalledWith(`${location.pathname}?run=3`);
      await userEvent.keyboard("{Enter}");
      await expect(navigate).toHaveBeenCalledTimes(3);

      await userEvent.keyboard("{Control>}");
      await userEvent.click(finding);
      await userEvent.keyboard("{/Control}");
      for (const name of ["step 14", "summary", "a site"]) {
        await userEvent.click(canvas.getByRole("link", { name }));
      }
      // The word joiner that keeps the arrow with the text goes unspoken.
      const external = canvas.getByRole("link", {
        name: /^guide to runs\u2060? \(opens in a new tab\)$/u,
      });
      await expect(external).toHaveAttribute("target", "_blank");
      await userEvent.click(external);

      await expect(navigate).toHaveBeenCalledTimes(3);
      await expect(browserFollowed).toEqual([false, false, false, true, true, true, true, true]);
    }),
};

// Widths at which the text wraps in different places.
const widths = Array.from({ length: 41 }, (_, step) => 140 + step);

/** An external link's arrow stays on the line with its last word, however the text wraps. */
export const ArrowOnItsLine: StoryObj = {
  name: "Arrow on its line",
  // Off the sidebar and docs page; its screenshot checks the layout.
  tags: ["!dev", "!autodocs", "screenshot"],
  render: () => (
    <>
      {widths.map((width) => (
        <div key={width} data-width={width} style={{ width }}>
          <Text as="p" variant="supporting">
            Follow the{" "}
            <Link href="https://docs.example.com/runs" external>
              guide to runs
            </Link>
          </Text>
        </div>
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const apart = [...canvasElement.querySelectorAll("[data-width]")]
      .filter((column) => {
        const words = present(present(column.querySelector("a")).firstChild);
        const lastLetter = document.createRange();
        lastLetter.setStart(words, present(words.textContent).length - 1);
        lastLetter.setEnd(words, present(words.textContent).length);
        const arrow = present(column.querySelector("svg")).getBoundingClientRect();
        return arrow.top >= lastLetter.getBoundingClientRect().bottom;
      })
      .map((column) => column.getAttribute("data-width"));
    await expect(apart).toEqual([]);
  },
};

/** Without a router, as in a static page, the browser follows every link. */
export const WithoutARouter: StoryObj = {
  name: "Without a router",
  render: () => <Link href="/findings/2">Another finding</Link>,
  play: async ({ canvas, userEvent }) =>
    recordingClicks(async (browserFollowed) => {
      await userEvent.click(canvas.getByRole("link", { name: "Another finding" }));
      await expect(browserFollowed).toEqual([true]);
    }),
};

// Leaves exported files to the browser, as a server might serve them.
const routesPages: Navigate = (path) => (path.startsWith("/exports/") ? false : undefined);

/**
 * The router can leave a link to the browser by returning false, such as one
 * to a file it doesn't serve.
 */
export const LeftToTheBrowser: StoryObj = {
  name: "Left to the browser",
  render: () => (
    <LinkProvider navigate={navigate}>
      <Link href="/exports/findings.csv">Findings as a spreadsheet</Link>
    </LinkProvider>
  ),
  play: async ({ canvas, userEvent }) =>
    recordingClicks(async (browserFollowed) => {
      navigate.mockImplementation(routesPages);
      await userEvent.click(canvas.getByRole("link", { name: "Findings as a spreadsheet" }));
      await expect(navigate).toHaveBeenCalledWith("/exports/findings.csv");
      await expect(browserFollowed).toEqual([true]);
    }),
};

/**
 * Links throughout the design system go through the router too: breadcrumbs,
 * navigation, a table's rows and a menu's links.
 */
export const ThroughoutTheSystem: StoryObj = {
  name: "Throughout the design system",
  render: () => (
    <LinkProvider navigate={navigate}>
      <Breadcrumbs
        trail={[{ label: "Checkout timeouts", href: "/investigations/checkout" }]}
        current="Agents plan against an end date the server quietly changed"
      />
      <Navigation.Root label="Acme">
        <Navigation.List>
          <Navigation.Item href="/findings" icon={conceptIcons.Finding}>
            Findings
          </Navigation.Item>
        </Navigation.List>
      </Navigation.Root>
      <Table.Root caption="Runs">
        <Table.Body>
          <Table.Row>
            <Table.RowHeader href="/runs/2">Run 2</Table.RowHeader>
          </Table.Row>
        </Table.Body>
      </Table.Root>
      <Menu.Root>
        <Menu.Trigger>Workspace</Menu.Trigger>
        <Menu.Popup>
          <Menu.LinkItem href="/settings/members">Members</Menu.LinkItem>
        </Menu.Popup>
      </Menu.Root>
    </LinkProvider>
  ),
  play: async ({ canvas, userEvent }) =>
    recordingClicks(async (browserFollowed) => {
      for (const name of ["Checkout timeouts", "Findings", "Run 2"]) {
        await userEvent.click(canvas.getByRole("link", { name }));
      }
      canvas.getByRole("button", { name: "Workspace" }).focus();
      await userEvent.keyboard("{Enter}");
      await expect(await screen.findByRole("menuitem", { name: "Members" })).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await expect(navigate.mock.calls).toEqual([
        ["/investigations/checkout"],
        ["/findings"],
        ["/runs/2"],
        ["/settings/members"],
      ]);
      await expect(browserFollowed).toEqual([false, false, false, false]);
    }),
};
