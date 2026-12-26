import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, waitFor } from "storybook/test";

import { present } from "../testing.ts";
import { Link } from "../link/Link.tsx";
import { Table } from "../table/Table.tsx";
import { InATable, Relative } from "./Figures.stories.tsx";
import { Time } from "./Figures.tsx";

const meta = {
  title: "Components/Data/Figures",
  tags: ["!dev", "!autodocs"],
  render: InATable.render,
} satisfies Meta;

export default meta;
type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

const startTime = (canvas: Canvas) => present(canvas.getAllByText("4 Jan 2027, 14:01:40")[0]);

const relativeTime = (canvas: Canvas) => present(canvas.getByText("3 hours ago").closest("time"));

const exactMoment = /^\d{1,2} \w+ \d{4}, \d{2}:\d{2}:\d{2}$/u;

const expectExactMomentShown = () =>
  waitFor(() => expect(screen.getByText(exactMoment)).toBeVisible());

const expectExactMomentGone = () =>
  waitFor(() => expect(screen.queryByText(exactMoment)).toBeNull());

export const MachinesReadTheMoment: StoryObj = {
  play: async ({ canvas }) => {
    await expect(startTime(canvas).tagName).toBe("TIME");
    await expect(startTime(canvas)).toHaveAttribute("datetime", "2027-01-04T14:01:40.000Z");
  },
};

export const MachinesReadTheDuration: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("1 min 12 s")).toHaveAttribute("datetime", "PT1M12S");
  },
};

export const CountOfOneIsSingular: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("1 step")).toBeVisible();
  },
};

export const DigitsLineUp: StoryObj = {
  play: async ({ canvas }) => {
    await expect(startTime(canvas)).toHaveStyle({ fontVariantNumeric: "tabular-nums" });
  },
};

export const RelativeTimeSaysTheExactMomentToo: StoryObj = {
  render: Relative.render,
  play: async ({ canvas }) => {
    await expect(relativeTime(canvas)).toHaveTextContent(
      /^3 hours ago \(\d{1,2} \w+ \d{4}, \d{2}:\d{2}:\d{2}\)$/u,
    );
  },
};

export const HoverShowsTheExactMoment: StoryObj = {
  render: Relative.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(relativeTime(canvas));
    await expectExactMomentShown();

    await userEvent.unhover(relativeTime(canvas));
    await expectExactMomentGone();
  },
};

export const FocusShowsTheExactMoment: StoryObj = {
  render: Relative.render,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await expect(relativeTime(canvas)).toHaveFocus();
    await expectExactMomentShown();

    relativeTime(canvas).blur();
    await expectExactMomentGone();
  },
};

export const WithinALinkOnlyTheLinkTakesFocus: StoryObj = {
  render: () => (
    <>
      <Link href="#latest">
        <Time value="2027-01-04T14:01:40Z" shows="relative" />
      </Link>
      <Table.Root caption="Runs">
        <Table.Body>
          <Table.Row>
            <Table.RowHeader href="#run">
              <Time value="2027-01-04T14:01:40Z" shows="relative" />
            </Table.RowHeader>
          </Table.Row>
        </Table.Body>
      </Table.Root>
    </>
  ),
  play: async ({ canvas, userEvent }) => {
    for (const link of canvas.getAllByRole("link")) {
      await userEvent.tab();
      await expect(link).toHaveFocus();
    }
    await userEvent.tab();
    await expect(document.body).toHaveFocus();
  },
};
