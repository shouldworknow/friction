import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { announcedFor, Announcer, useAnnounce } from "./Announcer.tsx";
import { present } from "../testing.ts";

const meta = {
  title: "Components/Feedback/Announcer",
  component: Announcer,
} satisfies Meta<typeof Announcer>;

export default meta;
type Story = StoryObj<typeof meta>;

function Refresh() {
  const announce = useAnnounce();
  return <Button onClick={() => announce("Findings refreshed")}>Refresh</Button>;
}

/**
 * Tells assistive technologies what happened, unseen, such as findings
 * refreshed. A message stays long enough to be read, then clears, so nobody
 * browsing the page later comes across it. Stories have one around them, as
 * an app's shell does.
 */
export const AnnouncedAfterARefresh = {
  name: "Announced after a refresh",
  args: { children: null },
  render: () => <Refresh />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Refresh" }));
  },
} satisfies Story;

const region = (role: "status" | "alert") =>
  present(document.querySelector<HTMLElement>(`[data-announcer] [role=${role}]`));

export const RegionsAreLiveFromTheStart: Story = {
  ...AnnouncedAfterARefresh,
  name: "Regions are live from the start",
  tags: ["!dev", "!autodocs"],
  play: async () => {
    await expect(region("status")).toHaveAttribute("aria-live", "polite");
    await expect(region("alert")).toHaveAttribute("aria-live", "assertive");
  },
};

export const AnnouncesUnseen: Story = {
  ...AnnouncedAfterARefresh,
  name: "Announces unseen",
  tags: ["!dev", "!autodocs"],
  play: async ({ canvas, userEvent }) => {
    const status = region("status");
    await userEvent.click(canvas.getByRole("button", { name: "Refresh" }));

    await waitFor(() => expect(status).toHaveTextContent("Findings refreshed"));
    await expect(status.getBoundingClientRect().width).toBeLessThanOrEqual(1);
  },
};

export const ClearsOnceRead: Story = {
  ...AnnouncedAfterARefresh,
  name: "Clears once read",
  tags: ["!dev", "!autodocs"],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(region("status")).toHaveTextContent("Findings refreshed"));

    await waitFor(() => expect(region("status")).toHaveTextContent(/^$/u), {
      timeout: announcedFor * 2,
    });
  },
};
