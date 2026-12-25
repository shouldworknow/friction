import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, spyOn, waitFor } from "storybook/test";

import { nestedRadius, present, radius } from "../../components/testing.ts";
import { Long, LongLine, LongSingleLine, RequestAndResponse } from "./Record.stories.tsx";
import { charactersShown, linesShown, Record } from "./Record.tsx";

const meta = {
  title: "Patterns/Record",
  tags: ["!dev", "!autodocs"],
  args: RequestAndResponse.args,
  render: (args) => <Record {...args} />,
} satisfies Meta<typeof Record>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const caption = (record: HTMLElement) => present(record.querySelector("figcaption > span"));

const capturedText = (canvas: Canvas) =>
  present(canvas.getByRole("figure").querySelector("pre")).innerText;

const showMore = (canvas: Canvas) => canvas.getByRole("button", { name: /^Show all/u });

export const NamedByItsCaptionInFull: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("figure", { name: "Request, Run 2, step 14" })).toBeVisible();
  },
};

function NextRecord() {
  const [text, setText] = useState(LongSingleLine.args.children);
  return (
    <>
      <Record label="Request">{text}</Record>
      <button type="button" onClick={() => setText(`Next: ${LongSingleLine.args.children}`)}>
        Next
      </button>
    </>
  );
}

export const OtherContentStartsClosed: Story = {
  render: () => <NextRecord />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(showMore(canvas));
    await userEvent.click(canvas.getByRole("button", { name: "Next" }));

    await expect(showMore(canvas)).toHaveAttribute("aria-expanded", "false");
  },
};

export const OriginLeadsToWhereItCameFrom: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "R2 S14, Run 2, step 14" })).toHaveAttribute(
      "href",
      "#run-2-step-14",
    );
  },
};

export const OriginLooksTheSameWithoutALink: Story = {
  render: RequestAndResponse.render,
  play: async ({ canvas }) => {
    const linked = canvas.getByRole("link", { name: "R2 S14, Run 2, step 14" });
    const unlinked = canvas.getByText("(R2 S14)");

    await expect(getComputedStyle(unlinked).fontFamily).toBe(getComputedStyle(linked).fontFamily);
  },
};

export const CaptionCopiesAsItReads: Story = {
  render: RequestAndResponse.render,
  play: async ({ canvas }) => {
    const captions = canvas.getAllByRole("figure").map((record) => caption(record).textContent);
    await expect(captions).toEqual(["Request (R2 S14)", "Response (R2 S14)"]);
  },
};

export const KeepsLineBreaksAndIndentation: Story = {
  play: async ({ canvas, args }) => {
    await expect(capturedText(canvas)).toBe(args.children);
  },
};

export const CopyButtonFollowsTheRecordsCorner: Story = {
  play: async ({ canvas }) => {
    const copy = canvas.getByRole("button", { name: "Copy request" });
    await expect(radius(copy)).toBe(nestedRadius(copy, canvas.getByRole("figure")));
  },
};

export const CopiesAsCaptured: Story = {
  play: async ({ canvas, args, userEvent }) => {
    const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await userEvent.click(canvas.getByRole("button", { name: "Copy request" }));

    await expect(write).toHaveBeenCalledWith(args.children);
  },
};

export const LongLineWraps: Story = {
  args: LongLine.args,
  render: LongLine.render,
  play: async ({ canvas }) => {
    const text = present(canvas.getByRole("figure").querySelector("pre"));
    const oneLine = Number.parseFloat(getComputedStyle(text).lineHeight);

    await expect(text.getBoundingClientRect().height).toBeGreaterThan(oneLine);
    await expect(text.scrollWidth).toBe(text.clientWidth);
  },
};

export const LongTextShowsItsFirstLines: Story = {
  args: Long.args,
  play: async ({ canvas, args }) => {
    const firstLines = args.children.split("\n").slice(0, linesShown).join("\n");

    await expect(capturedText(canvas).trimEnd()).toBe(firstLines);
    await expect(showMore(canvas)).toHaveAccessibleName("Show all 40 lines");
  },
};

export const ButtonShowsTheRest: Story = {
  args: Long.args,
  play: async ({ canvas, args, userEvent }) => {
    const button = showMore(canvas);
    await userEvent.click(button);

    await expect(capturedText(canvas)).toBe(args.children);
    await expect(button).toHaveAccessibleName("Show less");
  },
};

export const ButtonHidesTheRestAgain: Story = {
  args: Long.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(showMore(canvas));
    await expect(canvas.getByText(/ENG-139/u)).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Show less" }));

    await waitFor(() => expect(canvas.getByText(/ENG-139/u)).not.toBeVisible());
  },
};

export const FindInPageShowsTheRest: Story = {
  args: Long.args,
  play: async ({ canvas }) => {
    const rest = present(canvas.getByText(/ENG-139/u).closest("[hidden]"));
    await expect(rest).toHaveAttribute("hidden", "until-found");

    rest.dispatchEvent(new Event("beforematch", { bubbles: true }));

    await waitFor(() => expect(rest).toBeVisible());
  },
};

export const CopiesTheHiddenRestToo: Story = {
  args: Long.args,
  play: async ({ canvas, args, userEvent }) => {
    const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await userEvent.click(canvas.getByRole("button", { name: "Copy log" }));

    await expect(write).toHaveBeenCalledWith(args.children);
  },
};

export const VeryLongLineShowsItsStart: Story = {
  args: LongSingleLine.args,
  play: async ({ canvas, args }) => {
    await expect(capturedText(canvas)).toBe(args.children.slice(0, charactersShown));
    await expect(showMore(canvas)).toHaveAccessibleName("Show all 5,099 characters");
  },
};

export const RestOfAVeryLongLineCarriesOnAlongIt: Story = {
  args: LongSingleLine.args,
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(showMore(canvas));

    await expect(capturedText(canvas)).toBe(args.children);
  },
};
