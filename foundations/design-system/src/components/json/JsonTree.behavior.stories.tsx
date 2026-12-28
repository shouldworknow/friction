import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";

import { computedStyle, focusedControlStyle, present, settled } from "../testing.ts";
import { ManyMembers, Strings, ToolResponse } from "./JsonTree.stories.tsx";
import { JsonTree, shownAtOnce } from "./JsonTree.tsx";
import { parseJson } from "./parse.ts";

const meta = {
  title: "Patterns/Record/JSON tree",
  tags: ["!dev", "!autodocs"],
  args: ToolResponse.args,
  render: (args) => <JsonTree {...args} />,
} satisfies Meta<typeof JsonTree>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const row = (canvas: Canvas, name: string) =>
  present(present(canvas.getAllByText(name)[0]).closest("summary"));

const branch = (canvas: Canvas, name: string) => present(row(canvas, name).closest("details"));

const wordsShown = (element: HTMLElement) =>
  [...element.querySelectorAll("span")]
    .filter((span) => span.checkVisibility() && span.childElementCount === 0)
    .map((span) => span.textContent)
    .join("");

const members = (canvasElement: HTMLElement) =>
  canvasElement.querySelectorAll("ul ul > li > details");

export const LabelNamesTheTree: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Response" })).toBeVisible();
  },
};

export const LabelNamesJsonInAString: Story = {
  args: { node: present(parseJson(JSON.stringify('{"team": "Platform"}'))) },
  play: async ({ canvasElement }) => {
    await expect(present(canvasElement.querySelector("summary"))).toHaveTextContent(/^Response/u);
  },
};

export const LongNumbersKeepTheirDigits: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("12345678901234567890")).toBeVisible();
  },
};

export const ShortArrayStartsOpen: Story = {
  play: async ({ canvas }) => {
    await expect(branch(canvas, "issues:")).toHaveAttribute("open");
    await expect(wordsShown(row(canvas, "issues:"))).toBe("issues:[3 items]");
  },
};

export const ClosedObjectNamesItsFirstMembers: Story = {
  play: async ({ canvas }) => {
    await expect(wordsShown(row(canvas, "0:"))).toBe(
      '0:{id: "ENG-142", title: "Retry failed exports", estimate: 3.50, labels: […], assignee: null, blocked: false}',
    );
  },
};

export const PressOpensAnObject: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText('"Retry failed exports"')).not.toBeVisible();

    await userEvent.click(row(canvas, "0:"));
    await settled();

    await expect(canvas.getByText('"Retry failed exports"')).toBeVisible();
    await expect(canvas.getByText("3.50")).toBeVisible();
  },
};

export const OpenObjectSaysHowManyItHolds: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(row(canvas, "0:"));

    await expect(wordsShown(row(canvas, "0:"))).toBe("0:{6 keys}");
  },
};

export const MembersGrowIntoPlaceUnlessMotionIsReduced: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(row(canvas, "0:"));

    const contents = getComputedStyle(branch(canvas, "0:"), "::details-content");
    await expect(contents.transitionProperty).toBe("height, opacity, content-visibility");
    await expect(Number.parseFloat(contents.transitionDuration)).toBeLessThan(0.001);
  },
};

export const PreviewShortensALongString: Story = {
  args: Strings.args,
  play: async ({ canvas }) => {
    await expect(wordsShown(row(canvas, "0:"))).toBe(
      String.raw`0:{type: "text", text: "{\"cycle\":{\"id\":\"cyc_31\",\"status…}`,
    );
  },
};

const manyLines = String.raw`{"files": {"first": {"path": "C:\\new\\file.txt", "log": "One\nTwo"}}}`;

export const PreviewShortensAStringToItsFirstLine: Story = {
  args: { node: present(parseJson(manyLines)) },
  play: async ({ canvas }) => {
    // The path has a backslash before an n, and no line break.
    await expect(wordsShown(row(canvas, "first:"))).toBe(
      String.raw`first:{path: "C:\\new\\file.txt", log: "One…}`,
    );
  },
};

export const JsonInAStringShowsAsATree: Story = {
  args: Strings.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(row(canvas, "0:"));
    await userEvent.click(row(canvas, "text:"));
    await settled();

    await expect(within(row(canvas, "text:")).getByText("JSON in a string")).toBeVisible();
    await expect(canvas.getByText("assigned:")).toBeVisible();
  },
};

export const LongStringShowsItsStart: Story = {
  args: Strings.args,
  play: async ({ canvas }) => {
    await expect(branch(canvas, "summary:")).not.toHaveAttribute("open");
    await expect(wordsShown(row(canvas, "summary:"))).toBe(
      'summary:"Created a draft cycle for the Platform…',
    );
  },
};

export const LongStringOpensDecoded: Story = {
  args: Strings.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(row(canvas, "summary:"));
    await settled();

    await expect(wordsShown(row(canvas, "summary:"))).toBe("summary:126 characters");
    const decoded = canvas.getByText(/^Created a draft cycle/u);
    await expect(decoded).toBeVisible();
    await expect(decoded.textContent).toContain("January.\nAssigned ENG-142");
  },
};

export const LongKeyWrapsBesideItsValue: Story = {
  args: Strings.args,
  render: Strings.render,
  play: async ({ canvas }) => {
    const key = canvas.getByText("description_of_the_cycle_as_the_team_wrote_it:");
    const value = canvas.getByText('"Exports first, then capacity."');
    const oneLine = Number.parseFloat(getComputedStyle(key).lineHeight);

    await expect(key.getBoundingClientRect().height).toBeGreaterThan(oneLine);
    await expect(value.getBoundingClientRect().top).toBe(key.getBoundingClientRect().top);
  },
};

export const LongArrayStartsClosed: Story = {
  args: ManyMembers.args,
  play: async ({ canvas }) => {
    await expect(branch(canvas, "Results")).not.toHaveAttribute("open");
    await expect(wordsShown(row(canvas, "Results"))).toBe("Results[250 items]");
  },
};

export const LongArrayShowsAHundredAtATime: Story = {
  args: ManyMembers.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(row(canvas, "Results"));
    await expect(members(canvasElement)).toHaveLength(shownAtOnce);

    await userEvent.click(canvas.getByRole("button", { name: "Show 100 more of 150" }));
    await expect(members(canvasElement)).toHaveLength(2 * shownAtOnce);
  },
};

export const ShowingTheLastMembersRemovesTheButton: Story = {
  args: ManyMembers.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(row(canvas, "Results"));
    await userEvent.click(canvas.getByRole("button", { name: "Show 100 more of 150" }));
    await userEvent.click(canvas.getByRole("button", { name: "Show the last 50" }));

    await expect(members(canvasElement)).toHaveLength(250);
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

export const EndReachesTheButtonThatShowsMore: Story = {
  args: ManyMembers.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(row(canvas, "Results"));
    await settled();
    await userEvent.keyboard("{End}");

    await expect(canvas.getByRole("button", { name: "Show 100 more of 150" })).toHaveFocus();
  },
};

export const LeftMovesFromTheButtonToItsArray: Story = {
  args: ManyMembers.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(row(canvas, "Results"));
    await settled();
    canvas.getByRole("button", { name: "Show 100 more of 150" }).focus();
    await userEvent.keyboard("{ArrowLeft}");

    await expect(row(canvas, "Results")).toHaveFocus();
  },
};

export const TabReachesEachObjectAndArray: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(row(canvas, "Response")).toHaveFocus();

    await userEvent.tab();
    await expect(row(canvas, "issues:")).toHaveFocus();
  },
};

export const FocusedRowStandsOut: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.tab();
    await settled();

    await expect(
      computedStyle(
        row(canvas, "Response"),
        "background-color",
        "text-decoration-line",
        "outline-style",
      ),
    ).toEqual(focusedControlStyle(canvasElement));
  },
};

export const DownOrJMovesToTheNextRow: Story = {
  play: async ({ canvas, userEvent }) => {
    row(canvas, "issues:").focus();
    await userEvent.keyboard("{ArrowDown}j");

    await expect(row(canvas, "1:")).toHaveFocus();
  },
};

export const UpOrKMovesToTheRowBefore: Story = {
  play: async ({ canvas, userEvent }) => {
    row(canvas, "2:").focus();
    await userEvent.keyboard("{ArrowUp}k");

    await expect(row(canvas, "0:")).toHaveFocus();
  },
};

export const EndMovesToTheLastRow: Story = {
  play: async ({ canvas, userEvent }) => {
    row(canvas, "issues:").focus();
    await userEvent.keyboard("{End}");

    await expect(row(canvas, "2:")).toHaveFocus();
  },
};

export const HomeMovesToTheFirstRow: Story = {
  play: async ({ canvas, userEvent }) => {
    row(canvas, "2:").focus();
    await userEvent.keyboard("{Home}");

    await expect(row(canvas, "Response")).toHaveFocus();
  },
};

export const RightOpensAClosedObject: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(branch(canvas, "0:")).not.toHaveAttribute("open");

    row(canvas, "0:").focus();
    await userEvent.keyboard("{ArrowRight}");

    await expect(branch(canvas, "0:")).toHaveAttribute("open");
    await expect(row(canvas, "0:")).toHaveFocus();
  },
};

export const RightAgainMovesInAsItsMembersAppear: Story = {
  play: async ({ canvas, userEvent }) => {
    row(canvas, "0:").focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");

    await waitFor(() => expect(row(canvas, "labels:")).toHaveFocus());
  },
};

export const RightStaysWhereThereAreOnlyValues: Story = {
  play: async ({ canvas, userEvent }) => {
    row(canvas, "2:").focus();
    await userEvent.keyboard("{ArrowRight}");
    await settled();

    row(canvas, "parent:").focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    await settled();

    await expect(branch(canvas, "parent:")).toHaveAttribute("open");
    await expect(row(canvas, "parent:")).toHaveFocus();
  },
};

export const LeftMovesToTheObjectAround: Story = {
  play: async ({ canvas, userEvent }) => {
    row(canvas, "0:").focus();
    await userEvent.keyboard("{ArrowRight}");
    await settled();

    row(canvas, "labels:").focus();
    await userEvent.keyboard("{ArrowLeft}");

    await expect(row(canvas, "0:")).toHaveFocus();
  },
};

export const LeftClosesAnOpenObject: Story = {
  play: async ({ canvas, userEvent }) => {
    row(canvas, "0:").focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(branch(canvas, "0:")).toHaveAttribute("open");

    await userEvent.keyboard("{ArrowLeft}");

    await expect(branch(canvas, "0:")).not.toHaveAttribute("open");
    await expect(row(canvas, "0:")).toHaveFocus();
  },
};
