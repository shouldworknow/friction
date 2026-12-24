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
export const AnnouncedAfterARefresh: Story = {
  name: "Announced after a refresh",
  args: { children: null },
  render: () => <Refresh />,
  play: async ({ canvas, userEvent }) => {
    const status = present(document.querySelector("[role=status]"));
    await expect(status).toHaveAttribute("aria-live", "polite");
    await expect(document.querySelector("[role=alert]")).toHaveAttribute("aria-live", "assertive");

    await userEvent.click(canvas.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(status).toHaveTextContent("Findings refreshed"));
    // Unseen, but in the page for assistive technologies.
    await expect(status.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    await waitFor(() => expect(status).toHaveTextContent(/^$/u), { timeout: announcedFor * 2 });
  },
};
