import { createFileRoute } from "@tanstack/react-router";
import { ChooseSession } from "../import/choose.tsx";

export const Route = createFileRoute("/workspaces/$workspace/sources/import")({
  component: () => <ChooseSession workspace={Route.useParams().workspace} />,
});
