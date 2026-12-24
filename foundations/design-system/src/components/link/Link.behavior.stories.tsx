import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen } from "storybook/test";

import { ThroughoutTheSystem, WithinText, WithoutARouter } from "./Link.stories.tsx";
import { navigate } from "./testing.ts";

let browserFollowed: boolean[] = [];

/** Records whether the browser would follow each click on a link, then stops it. */
function recordClicks() {
  navigate.mockReset();
  browserFollowed = [];
  const record = (event: Event) => {
    if (!(event.target instanceof Element && event.target.closest("a"))) return;
    browserFollowed.push(!event.defaultPrevented);
    event.preventDefault();
  };
  // On the document, so it runs after the application's own handlers.
  document.addEventListener("click", record);
  return () => document.removeEventListener("click", record);
}

const meta = {
  title: "Components/Navigation/Link",
  tags: ["!dev", "!autodocs"],
  beforeEach: recordClicks,
  render: WithinText.render,
} satisfies Meta;

export default meta;

type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

const link = (canvas: Canvas, name: string | RegExp) => canvas.getByRole("link", { name });

async function expectRouted(...paths: string[]) {
  await expect(navigate.mock.calls).toEqual(paths.map((path) => [path]));
  await expect(browserFollowed).toEqual(paths.map(() => false));
}

async function expectLeftToTheBrowser() {
  await expect(navigate).not.toHaveBeenCalled();
  await expect(browserFollowed).toEqual([true]);
}

export const RouterFollowsALink: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(link(canvas, "another finding"));

    await expectRouted("/findings/2");
  },
};

export const EnterFollowsALink: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    link(canvas, "another finding").focus();
    await userEvent.keyboard("{Enter}");

    await expectRouted("/findings/2");
  },
};

export const RelativeLinkResolvesAgainstThePage: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(link(canvas, "run 3"));

    await expectRouted(`${location.pathname}?run=3`);
  },
};

export const OpeningInANewTabIsLeftToTheBrowser: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.keyboard("{Control>}");
    await userEvent.click(link(canvas, "another finding"));
    await userEvent.keyboard("{/Control}");

    await expectLeftToTheBrowser();
  },
};

export const MovingWithinThePageIsLeftToTheBrowser: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(link(canvas, "step 14"));

    await expectLeftToTheBrowser();
  },
};

export const MovingToTheTopIsLeftToTheBrowser: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(link(canvas, "summary"));

    await expectLeftToTheBrowser();
  },
};

export const LeavingForAnotherSiteIsLeftToTheBrowser: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(link(canvas, "a site"));

    await expectLeftToTheBrowser();
  },
};

export const ExternalLinkIsLeftToTheBrowser: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(link(canvas, /^guide to runs/u));

    await expectLeftToTheBrowser();
  },
};

export const ExternalLinkSaysItOpensInANewTab: StoryObj = {
  play: async ({ canvas }) => {
    const wordJoiner = "\u2060";
    const name = new RegExp(`^guide to runs${wordJoiner}? \\(opens in a new tab\\)$`, "u");

    await expect(link(canvas, name)).toHaveAttribute("target", "_blank");
  },
};

export const BrowserFollowsLinksWithoutARouter: StoryObj = {
  render: WithoutARouter.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(link(canvas, "Another finding"));

    await expectLeftToTheBrowser();
  },
};

export const RouterCanLeaveALinkToTheBrowser: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    navigate.mockReturnValue(false);
    await userEvent.click(link(canvas, "another finding"));

    await expect(navigate).toHaveBeenCalledWith("/findings/2");
    await expect(browserFollowed).toEqual([true]);
  },
};

export const RouterFollowsOtherComponentsLinks: StoryObj = {
  render: ThroughoutTheSystem.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(link(canvas, "Checkout timeouts"));
    await userEvent.click(link(canvas, "Findings"));
    await userEvent.click(link(canvas, "Run 2"));

    await expectRouted("/investigations/checkout", "/findings", "/runs/2");
  },
};

export const RouterFollowsAMenusLinkOnEnter: StoryObj = {
  render: ThroughoutTheSystem.render,
  play: async ({ canvas, userEvent }) => {
    canvas.getByRole("button", { name: "Workspace" }).focus();
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("menuitem", { name: "Members" })).toHaveFocus();

    await userEvent.keyboard("{Enter}");

    await expectRouted("/settings/members");
  },
};
