import { Button, Heading, Stack, StandalonePage, Text, TextField } from "@friction/design-system";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type SubmitEvent, useState } from "react";
import { createWorkspace, workspacesQuery } from "./data.ts";

/** Asks for a name before there's anywhere to keep Sources. */
export function FirstWorkspace() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string>();
  const [creating, setCreating] = useState(false);

  const create = async () => {
    setCreating(true);
    const created = await createWorkspace({ data: { name } }).catch(() => ({
      problem: "Friction couldn’t create it. Try again.",
    }));
    if ("problem" in created) {
      setCreating(false);
      setProblem(created.problem);
      return;
    }
    // It stays pending until the next page shows, since another press would create it again.
    await queryClient.invalidateQueries(workspacesQuery);
    await navigate({
      to: "/workspaces/$workspace/sources",
      params: { workspace: created.name },
    });
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    void create();
  };

  return (
    <StandalonePage>
      <form onSubmit={submit}>
        <Stack gap={5}>
          <Stack gap={2}>
            <Heading level={1}>Create a workspace</Heading>
            <Text as="p" variant="supporting">
              A workspace keeps the sources of one project or team apart from others.
            </Text>
          </Stack>
          <TextField
            label="Name"
            value={name}
            onValueChange={setName}
            error={problem}
            placeholder="Acme"
            required
          />
          <Button type="submit" emphasis="primary" pending={creating}>
            Create workspace
          </Button>
        </Stack>
      </form>
    </StandalonePage>
  );
}
