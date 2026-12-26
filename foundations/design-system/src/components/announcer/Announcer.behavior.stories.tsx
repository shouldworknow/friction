import type { Meta, StoryObj } from "@storybook/react-vite";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, fn, waitFor, within } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { Announcer, useAnnounce } from "./Announcer.tsx";

const meta = {
  title: "Components/Feedback/Announcer",
  tags: ["!dev", "!autodocs"],
} satisfies Meta;

export default meta;

function Refresh() {
  const announce = useAnnounce();
  return <Button onClick={() => announce("Findings refreshed")}>Refresh</Button>;
}

const disagreed = fn();

export const ServersPageComesToLife: StoryObj = {
  render: () => <div data-testid="page" />,
  play: async ({ canvas, userEvent }) => {
    disagreed.mockReset();
    const page = (
      <Announcer>
        <Refresh />
      </Announcer>
    );
    const container = canvas.getByTestId("page");
    const regions = document.querySelectorAll("[data-announcer]").length;
    container.innerHTML = renderToString(page);

    const root = hydrateRoot(container, page, { onRecoverableError: disagreed });
    await waitFor(() =>
      expect(document.querySelectorAll("[data-announcer]")).toHaveLength(regions + 1),
    );
    await userEvent.click(within(container).getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(document.body).toHaveTextContent("Findings refreshed"));

    await expect(disagreed).not.toHaveBeenCalled();
    root.unmount();
  },
};
