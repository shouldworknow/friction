import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, waitFor, within } from "storybook/test";

import { TextField } from "../field/TextField.tsx";
import { conceptIcons } from "../icon/concepts.ts";
import { Stack } from "../layout/Layout.tsx";
import {
  closed,
  middle,
  present,
  radius,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { CompareAfterAChange, Open, WithFields } from "./Dialog.stories.tsx";
import { Dialog } from "./Dialog.tsx";

const meta = {
  title: "Components/Overlays/Dialog",
  tags: ["!dev", "!autodocs"],
  render: CompareAfterAChange.render,
} satisfies Meta;

export default meta;

type Play = Parameters<NonNullable<StoryObj["play"]>>[0];
type Canvas = Play["canvas"];

const trigger = (canvas: Canvas) => canvas.getByRole("button", { name: "Compare after a change" });

const button = (name: string) => screen.getByRole("button", { name });

async function dialogOpen() {
  const dialog = await screen.findByRole("dialog", { name: "Compare after a change" });
  await settled();
  return dialog;
}

async function openDialog({ canvas, userEvent }: Pick<Play, "canvas" | "userEvent">) {
  await userEvent.click(trigger(canvas));
  return dialogOpen();
}

async function expectClosedReturningFocus(canvas: Canvas) {
  await closed("dialog");
  await expect(trigger(canvas)).toHaveFocus();
}

async function expectFill(element: Element, forced: "ButtonFace" | "Canvas", color: string) {
  await expect(getComputedStyle(element).backgroundColor).toBe(
    whenForced(systemColor(forced), color),
  );
}

export const SaysWhatWillHappen: StoryObj = {
  render: Open.render,
  play: async () => {
    await expect(await dialogOpen()).toHaveAccessibleDescription(/compares each experience/);
  },
};

export const FocusMovesInside: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const dialog = await openDialog({ canvas, userEvent });

    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  },
};

export const SitsOnARaisedSurface: StoryObj = {
  render: Open.render,
  play: async () => {
    const dialog = await dialogOpen();

    await expectFill(dialog, "Canvas", resolvedColor("surface.raised", dialog));
  },
};

export const PrimaryActionIsFilled: StoryObj = {
  render: Open.render,
  play: async () => {
    const dialog = await dialogOpen();

    await expectFill(
      button("Start comparison"),
      "ButtonFace",
      resolvedColor("accent.solid", dialog),
    );
  },
};

export const SecondaryActionKeepsAButtonsFill: StoryObj = {
  render: WithFields.render,
  play: async () => {
    const dialog = await dialogOpen();

    await expectFill(button("Cancel"), "ButtonFace", resolvedColor("surface.button", dialog));
  },
};

export const CompletingItReturnsFocus: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await openDialog({ canvas, userEvent });
    await userEvent.click(button("Start comparison"));

    await expectClosedReturningFocus(canvas);
  },
};

const started = fn();

const comparison = () => (
  <Dialog.Root>
    <Dialog.Trigger>Compare after a change</Dialog.Trigger>
    <Dialog.Popup title="Compare after a change" onSubmit={started}>
      <Dialog.Actions>
        <Dialog.Close>Cancel</Dialog.Close>
        <Dialog.Submit>Start comparison</Dialog.Submit>
      </Dialog.Actions>
    </Dialog.Popup>
  </Dialog.Root>
);

export const PrimaryActionCompletesIt: StoryObj = {
  render: comparison,
  play: async ({ canvas, userEvent }) => {
    await openDialog({ canvas, userEvent });
    await userEvent.click(button("Start comparison"));

    await expect(started).toHaveBeenCalledOnce();
  },
};

export const EscapeLeavesTheTask: StoryObj = {
  render: comparison,
  play: async ({ canvas, userEvent }) => {
    await openDialog({ canvas, userEvent });
    await userEvent.keyboard("{Escape}");

    await expectClosedReturningFocus(canvas);
    await expect(started).not.toHaveBeenCalled();
  },
};

export const CancelLeavesTheTask: StoryObj = {
  render: comparison,
  play: async ({ canvas, userEvent }) => {
    await openDialog({ canvas, userEvent });
    await userEvent.click(button("Cancel"));

    await closed("dialog");
    await expect(started).not.toHaveBeenCalled();
  },
};

export const ClickOutsideLeavesTheTask: StoryObj = {
  render: comparison,
  play: async ({ canvas, userEvent }) => {
    const dialog = await openDialog({ canvas, userEvent });
    await userEvent.click(present(dialog.parentElement));

    await closed("dialog");
    await expect(started).not.toHaveBeenCalled();
  },
};

export const CloseButtonIsLevelWithTheTitle: StoryObj = {
  render: Open.render,
  play: async () => {
    const dialog = await dialogOpen();

    const title = within(dialog).getByRole("heading", { name: "Compare after a change" });
    const middleOfFirstLine =
      title.getBoundingClientRect().top + parseFloat(getComputedStyle(title).lineHeight) / 2;
    await expect(Math.abs(middle(button("Close")) - middleOfFirstLine)).toBeLessThanOrEqual(1);
  },
};

export const CloseButtonLinesUpWithTheActions: StoryObj = {
  render: Open.render,
  play: async () => {
    await dialogOpen();

    await expect(button("Close").getBoundingClientRect().right).toBe(
      button("Start comparison").getBoundingClientRect().right,
    );
  },
};

export const CloseButtonComesAfterTheTask: StoryObj = {
  render: Open.render,
  play: async ({ userEvent }) => {
    await dialogOpen();
    button("Start comparison").focus();
    await userEvent.tab();

    await expect(button("Close")).toHaveFocus();
  },
};

export const CloseButtonLeavesTheTask: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await openDialog({ canvas, userEvent });
    button("Close").focus();
    await userEvent.keyboard("{Enter}");

    await expectClosedReturningFocus(canvas);
  },
};

export const ShowsItsFields: StoryObj = {
  render: WithFields.render,
  play: async () => {
    const dialog = within(await dialogOpen());

    await expect(dialog.getByRole("radiogroup", { name: "Runs to repeat" })).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "What changed" })).toBeVisible();
  },
};

export const FieldsStandEvenlyApart: StoryObj = {
  render: WithFields.render,
  play: async () => {
    const dialog = await dialogOpen();

    const form = present(dialog.querySelector("form"));
    const [header, fields, actions] = [present(dialog.firstElementChild), ...form.children].map(
      (part) => part.getBoundingClientRect(),
    );
    const above = present(fields).top - present(header).bottom;
    const below = present(actions).top - present(fields).bottom;
    await expect(above).toBe(below);
  },
};

export const CornersSoftenWithSize: StoryObj = {
  render: WithFields.render,
  play: async () => {
    const dialog = await dialogOpen();

    await expect(`${radius(dialog)}px`).toBe(resolvedLength("radii.xl", dialog));
    await expect(radius(screen.getByRole("textbox", { name: "What changed" }))).toBe(
      radius(button("Start comparison")),
    );
  },
};

const tallerThanTheWindow = () => (
  <Dialog.Root defaultOpen>
    <Dialog.Trigger icon={conceptIcons.Comparison}>Compare after a change</Dialog.Trigger>
    <Dialog.Popup
      title="Compare after a change"
      description="Friction runs the scenario again against the changed system, and compares each experience with this investigation as the baseline."
    >
      <Stack gap={2}>
        {Array.from({ length: 30 }, (_, run) => (
          <p key={run}>
            Run {run + 1} repeats the scenario with the same actors, so its experience can be
            compared with the same run before the change.
          </p>
        ))}
      </Stack>
      <Dialog.Actions>
        <Dialog.Close>Cancel</Dialog.Close>
        <Dialog.Submit>Start comparison</Dialog.Submit>
      </Dialog.Actions>
    </Dialog.Popup>
  </Dialog.Root>
);

export const Tall: StoryObj = {
  tags: ["screenshot"],
  render: tallerThanTheWindow,
  play: async () => {
    const viewport = present((await dialogOpen()).parentElement);
    await expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight);

    viewport.scrollTop = 0;

    const title = screen.getByRole("heading", { name: "Compare after a change" });
    await waitFor(() => expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(0));
  },
};

export const TallScrollsToWhereFocusStarts: StoryObj = {
  render: tallerThanTheWindow,
  play: async () => {
    await dialogOpen();

    await expect(button("Cancel")).toHaveFocus();
    await expect(button("Cancel").getBoundingClientRect().bottom).toBeLessThanOrEqual(innerHeight);
  },
};

const pageSubmitted = fn();

function NamedComparison() {
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string>();
  const submit = (fields: FormData) => {
    const name = fields.get("name");
    if (name === "") {
      setError("Name it, such as by what changed.");
      return;
    }
    started({ name });
    setOpen(false);
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        pageSubmitted();
      }}
    >
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Popup title="Compare after a change" onSubmit={submit}>
          <TextField label="Name of the comparison" name="name" required error={error} />
          <Dialog.Actions>
            <Dialog.Close>Cancel</Dialog.Close>
            <Dialog.Submit>Start comparison</Dialog.Submit>
          </Dialog.Actions>
        </Dialog.Popup>
      </Dialog.Root>
    </form>
  );
}

const nameField = () => screen.findByRole("textbox", { name: "Name of the comparison" });

export const EnterInAFieldCompletesIt: StoryObj = {
  render: () => <NamedComparison />,
  play: async ({ userEvent }) => {
    await userEvent.type(await nameField(), "After the date fix{Enter}");

    await expect(started).toHaveBeenCalledExactlyOnceWith({ name: "After the date fix" });
    await closed("dialog");
  },
};

export const EmptyRequiredFieldSaysWhy: StoryObj = {
  render: () => <NamedComparison />,
  play: async ({ userEvent }) => {
    const name = await nameField();
    await userEvent.type(name, "{Enter}");

    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAccessibleDescription("Name it, such as by what changed.");
    await expect(started).not.toHaveBeenCalled();
  },
};

export const LeavesAFormAroundItAlone: StoryObj = {
  render: () => <NamedComparison />,
  play: async ({ userEvent }) => {
    await userEvent.type(await nameField(), "After the date fix{Enter}");
    await closed("dialog");

    await expect(pageSubmitted).not.toHaveBeenCalled();
  },
};
