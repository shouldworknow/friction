import { paths } from "../paths.ts";

export const importTrail = (workspace: string) => [
  { label: "Sources", href: paths.sources(workspace) },
  { label: "Import a session", href: paths.sessions(workspace) },
];
