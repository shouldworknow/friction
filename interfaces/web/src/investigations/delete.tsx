import { Confirmation, Menu, Notice } from "@friction/design-system";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Ellipsis, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Investigation } from "../../contract.ts";
import { deleteInvestigation, investigationQuery, investigationsQuery } from "../data.ts";
import { useTellNext } from "../news.tsx";
import { paths } from "../paths.ts";

interface InvestigationMenuProps {
  workspace: string;
  investigation: Investigation;
}

/** What a person can do with a whole Investigation. */
export function InvestigationMenu({ workspace, investigation }: InvestigationMenuProps) {
  const [asking, setAsking] = useState(false);
  const { remove, removing, problem, forget } = useDelete(workspace, investigation.id);
  return (
    <>
      <Menu.Root>
        <Menu.Trigger icon={Ellipsis} label="More actions" />
        <Menu.Popup>
          <Menu.Item icon={Trash2} onClick={() => setAsking(true)}>
            Delete investigation
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
      <Confirmation
        open={asking}
        onOpenChange={(open) => {
          setAsking(open);
          forget();
        }}
        title="Delete this investigation?"
        description={`${goesWithIt(investigation)} You can’t undo this.`}
        confirm={removing ? "Deleting…" : "Delete investigation"}
        onConfirm={remove}
        pending={removing}
      >
        {problem !== undefined && (
          <Notice tone="error" title="Couldn’t delete the investigation">
            {problem}
          </Notice>
        )}
      </Confirmation>
    </>
  );
}

function goesWithIt({ findings }: Investigation) {
  if (findings.length === 0) return "The sources it examined stay.";
  const them = findings.length === 1 ? "Its finding goes" : `Its ${findings.length} findings go`;
  return `${them} with it. The sources it examined stay.`;
}

function useDelete(workspace: string, investigation: string) {
  const { history } = useRouter();
  const queryClient = useQueryClient();
  const tellNext = useTellNext();
  const { mutate, isPending, data, isError, reset } = useMutation({
    mutationFn: () => deleteInvestigation({ data: { workspace, investigation } }),
    onSuccess: async (refused) => {
      if (refused) return;
      await queryClient.invalidateQueries({ queryKey: investigationsQuery(workspace).queryKey });
      tellNext("Investigation deleted");
      history.push(paths.investigations(workspace));
      // Going back must not show what is gone.
      queryClient.removeQueries({
        queryKey: investigationQuery(workspace, investigation).queryKey,
      });
    },
  });
  return {
    remove: () => mutate(),
    removing: isPending,
    problem: isError ? "Friction may have stopped or restarted. Try again." : data?.problem,
    forget: reset,
  };
}
