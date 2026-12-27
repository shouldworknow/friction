import {
  type Breadcrumb,
  Breadcrumbs,
  conceptIcons,
  type Command,
  CommandPalette,
  CommandPaletteTrigger,
  Menu,
  Navigation,
  Shell,
} from "@friction/design-system";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { FileText, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { investigationsQuery } from "./investigations/data.ts";
import { sourcesQuery } from "./sources/data.ts";
import { workspacesQuery } from "./workspaces/data.ts";
import { nameOf } from "./investigations/words.ts";
import { LatestNews } from "./news.tsx";
import { paths } from "./paths.ts";
import { sourceName } from "./sources/words.ts";

type Part = "investigations" | "sources";

interface PageProps {
  workspace: string;
  /** The part of the Workspace it belongs to, which the navigation marks. */
  within?: Part;
  /** The page's name, which the top bar shows. */
  name: string;
  above?: Breadcrumb[];
  actions?: ReactNode;
  children: ReactNode;
}

/** A page of a Workspace, beside its navigation. */
export function Page({
  workspace,
  within = "sources",
  name,
  above = [],
  actions,
  children,
}: PageProps) {
  return (
    <Shell.Root
      sidebar={<Sidebar workspace={workspace} within={within} />}
      header={
        <Shell.Header actions={actions}>
          <Breadcrumbs trail={above} current={name} />
        </Shell.Header>
      }
    >
      {children}
      <LatestNews />
    </Shell.Root>
  );
}

function Sidebar({ workspace, within }: { workspace: string; within: Part }) {
  const { data: workspaces } = useSuspenseQuery(workspacesQuery);
  const [searching, setSearching] = useState(false);
  const others = workspaces.filter(({ name }) => name !== workspace);
  return (
    <>
      <Shell.Sidebar
        header={
          <>
            <Navigation.Workspace name={workspace}>
              {others.map(({ id, name }) => (
                <Menu.LinkItem key={id} href={paths.sources(name)}>
                  {name}
                </Menu.LinkItem>
              ))}
            </Navigation.Workspace>
            <CommandPaletteTrigger onOpen={() => setSearching(true)} />
          </>
        }
        footer={<Navigation.Help />}
      >
        <Navigation.Root label={workspace}>
          <Navigation.List>
            <Navigation.Item
              href={paths.investigations(workspace)}
              icon={conceptIcons.Investigation}
              current={within === "investigations"}
            >
              Investigations
            </Navigation.Item>
            <Navigation.Item
              href={paths.sources(workspace)}
              icon={FileText}
              current={within === "sources"}
            >
              Sources
            </Navigation.Item>
          </Navigation.List>
        </Navigation.Root>
      </Shell.Sidebar>
      <Palette workspace={workspace} open={searching} onOpenChange={setSearching} />
    </>
  );
}

interface PaletteProps {
  workspace: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function Palette({ workspace, open, onOpenChange }: PaletteProps) {
  const { history } = useRouter();
  const { data: sources } = useQuery({ ...sourcesQuery(workspace), enabled: open });
  const { data: investigations } = useQuery({ ...investigationsQuery(workspace), enabled: open });
  const go = (path: string) => () => history.push(path);
  const found = (sources ?? []).map((source): Command => ({
    id: source.id,
    label: sourceName(source),
    icon: FileText,
    onSelect: go(paths.source(workspace, source.id)),
  }));
  const asked = (investigations ?? []).map((investigation): Command => ({
    id: investigation.id,
    label: nameOf(investigation),
    icon: conceptIcons.Investigation,
    onSelect: go(paths.investigation(workspace, investigation.id)),
  }));
  const actions: Command[] = [
    {
      id: "investigate",
      label: "New investigation",
      icon: Plus,
      onSelect: go(paths.newInvestigation(workspace)),
    },
    {
      id: "import",
      label: "Import a session",
      icon: Plus,
      onSelect: go(paths.sessions(workspace)),
    },
  ];
  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      label="Search"
      placeholder="Search investigations, sources and actions"
      groups={[
        { label: "Actions", commands: actions },
        { label: "Investigations", commands: asked },
        { label: "Sources", commands: found },
      ]}
    />
  );
}
