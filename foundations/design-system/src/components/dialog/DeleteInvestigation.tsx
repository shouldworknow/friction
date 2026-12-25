import { Ellipsis, Trash2 } from "lucide-react";
import { useState } from "react";

import { Menu } from "../menu/Menu.tsx";
import { Notice } from "../notice/Notice.tsx";
import { Confirmation } from "./Confirmation.tsx";

interface DeleteInvestigationProps {
  fails?: boolean;
  milliseconds?: number;
  starts?: "closed" | "open" | "pending" | "failed";
  onDeleted?: () => void;
}

export function DeleteInvestigation({
  fails = false,
  milliseconds = 200,
  starts = "closed",
  onDeleted,
}: DeleteInvestigationProps) {
  const [open, setOpen] = useState(starts !== "closed");
  const [pending, setPending] = useState(starts === "pending");
  const [failed, setFailed] = useState(starts === "failed");
  const remove = () => {
    setPending(true);
    setFailed(false);
    setTimeout(() => {
      setPending(false);
      if (fails) {
        setFailed(true);
        return;
      }
      onDeleted?.();
      setOpen(false);
    }, milliseconds);
  };
  return (
    <>
      <Menu.Root>
        <Menu.Trigger icon={Ellipsis} label="More actions" />
        <Menu.Popup>
          <Menu.Item icon={Trash2} onClick={() => setOpen(true)}>
            Delete investigation
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
      <Confirmation
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setFailed(false);
        }}
        title="Delete this investigation?"
        description="Its 3 runs and their evidence go with it. You can't undo this."
        confirm={pending ? "Deleting…" : "Delete investigation"}
        onConfirm={remove}
        pending={pending}
      >
        {failed && (
          <Notice tone="error" title="Couldn't delete the investigation">
            Friction couldn't reach its storage. Try again in a moment.
          </Notice>
        )}
      </Confirmation>
    </>
  );
}
