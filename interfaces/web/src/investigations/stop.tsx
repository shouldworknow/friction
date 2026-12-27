import { Button, useToast } from "@friction/design-system";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { investigationQuery, investigationsQuery, stopInvestigation } from "../data.ts";

interface StopProps {
  workspace: string;
  investigation: string;
}

/** Stops the analyst. What it found by then is lost, but the Investigation stays. */
export function StopButton({ workspace, investigation }: StopProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const tell = (description: string) =>
    toast.show({ title: "Couldn’t stop the analysis", description, tone: "error" });
  const { mutate, isPending } = useMutation({
    mutationFn: () => stopInvestigation({ data: { workspace, investigation } }),
    onSuccess: async (refused) => {
      if (refused) tell(refused.problem);
      await queryClient.invalidateQueries({
        queryKey: investigationQuery(workspace, investigation).queryKey,
      });
      void queryClient.invalidateQueries({ queryKey: investigationsQuery(workspace).queryKey });
    },
    onError: () => tell("Friction may have stopped or restarted. Try again."),
  });
  return (
    <Button size="small" pending={isPending} onClick={() => mutate()}>
      {isPending ? "Stopping…" : "Stop"}
    </Button>
  );
}
