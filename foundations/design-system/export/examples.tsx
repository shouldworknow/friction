import type { ReactNode } from "react";
import * as icons from "lucide-react";

import {
  Actor,
  Announcer,
  Badge,
  BeforeAfter,
  Breadcrumbs,
  Button,
  Checkbox,
  Citation,
  Combobox,
  CommandPalette,
  CommandPaletteTrigger,
  conceptIcons,
  Confirmation,
  CopyButton,
  Count,
  Dialog,
  Disclosure,
  Duration,
  Empty,
  Entries,
  ErrorState,
  FilterBar,
  FormSection,
  Heading,
  Inline,
  Interpretation,
  Link,
  Loading,
  Menu,
  Navigation,
  Notice,
  NumberField,
  Occurrences,
  PageHeader,
  Picker,
  Popover,
  Progress,
  Properties,
  RadioGroup,
  Reading,
  Record,
  ScrollArea,
  SecretField,
  Select,
  Shell,
  Shortcut,
  ShortcutProvider,
  Stack,
  StandalonePage,
  Status,
  Switch,
  Table,
  Tabs,
  Text,
  TextField,
  Time,
  Timeline,
  ToastProvider,
  useAnnounce,
  useShortcut,
  useToast,
} from "../src/index.ts";

const open = false;
const steps = ["Opened the planning view", "Read the cycle’s dates"];
const noop = () => {};
const setOpen = noop;
const openSearch = noop;
const search = noop;
const goToFindings = noop;
const start = noop;
const remove = noop;
const restore = noop;
const retry = noop;
const clear = noop;
const addStrength = noop;

function Archive() {
  const { show } = useToast();
  return (
    <Button
      onClick={() => {
        show({
          title: "Investigation archived",
          tone: "success",
          action: { label: "Undo", onClick: restore },
        });
      }}
    >
      Archive
    </Button>
  );
}

function Refresh() {
  const announce = useAnnounce();
  return (
    <Button
      onClick={() => {
        announce("Findings refreshed");
      }}
    >
      Refresh
    </Button>
  );
}

function Search() {
  useShortcut("Mod+K", openSearch, { label: "Search" });
  return null;
}

/**
 * An example of each component, by the name of its card. The export quotes
 * each one as it's written here, after any component above that it uses.
 */
export const examples: { [card: string]: ReactNode } = {
  Button: (
    <Inline gap={2}>
      <Button emphasis="primary">Start investigation</Button>
      <Button icon={conceptIcons.Comparison}>Compare after a change</Button>
      <Button icon={icons.ChevronRight} label="Next finding" />
    </Inline>
  ),
  CopyButton: <CopyButton text="POST /v1/cycles" />,
  Menu: (
    <Menu.Root>
      <Menu.Trigger icon={icons.Ellipsis} label="More actions" size="small" />
      <Menu.Popup>
        <Menu.Item>Rename</Menu.Item>
        <Menu.Item>Duplicate</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
  TextField: (
    <TextField
      label="System’s address"
      description="Where the actors reach the system."
      prefix="https://"
      name="address"
    />
  ),
  NumberField: (
    <NumberField
      label="Timeout"
      description="How long an actor may take over one step."
      defaultValue={30}
      min={5}
      suffix="seconds"
    />
  ),
  SecretField: (
    <SecretField
      label="API key"
      showLabel="Show API key"
      description="From the system’s settings. Friction uses it to start runs."
    />
  ),
  Select: (
    <Select
      label="Scenario"
      placeholder="Choose a scenario"
      options={[
        { value: "plan", label: "Plan the next cycle" },
        { value: "triage", label: "Triage new issues" },
      ]}
    />
  ),
  Combobox: (
    <Combobox
      label="Scenario"
      placeholder="Search scenarios"
      options={[
        { value: "plan", label: "Plan the next cycle" },
        { value: "triage", label: "Triage new issues" },
      ]}
    />
  ),
  Checkbox: <Checkbox label="Repeat only the runs with this finding" defaultChecked />,
  RadioGroup: (
    <RadioGroup
      label="Runs to repeat"
      defaultValue="all"
      options={[
        {
          value: "all",
          label: "All 5 runs",
          description: "Shows whether the change helped everywhere.",
        },
        { value: "affected", label: "The 4 runs with this finding" },
      ]}
    />
  ),
  Switch: <Switch label="Record screenshots" defaultChecked />,
  Entries: (
    <Entries.Root label="Findings">
      <Entries.Item
        title="The tracker rejects overlapping dates without naming the overlap"
        level={3}
        href="#finding"
        description="Three agents asked for a cycle that began on the last day of the one before."
      />
    </Entries.Root>
  ),
  FormSection: (
    <FormSection title="Runs" description="How every investigation of this system runs.">
      <NumberField label="Timeout" defaultValue={30} suffix="seconds" />
      <Switch label="Record screenshots" defaultChecked />
    </FormSection>
  ),
  Notice: (
    <Notice tone="warning" title="Run 3 was interrupted after step 9.">
      The connection to the server closed. The evidence up to step 9 is kept.
    </Notice>
  ),
  Status: (
    <Status kind="active" detail="at step 14" progress={14}>
      Running
    </Status>
  ),
  Progress: <Progress label="Runs" value={3} max={8} valueText="3 of 8 finished" />,
  Loading: <Loading label="Loading findings" />,
  Empty: (
    <Empty
      scene="experiences"
      title="No experiences yet"
      description="Start an investigation to see what it’s like for an actor to use your software."
    />
  ),
  ErrorState: (
    <ErrorState
      title="Couldn’t load findings"
      description="Friction couldn’t reach its server. Check that it’s running, then try again."
      action={
        <Button size="small" icon={icons.RotateCcw} onClick={retry}>
          Try again
        </Button>
      }
    />
  ),
  ToastProvider: (
    <ToastProvider>
      <Archive />
    </ToastProvider>
  ),
  Announcer: (
    <Announcer>
      <Refresh />
    </Announcer>
  ),
  Shell: (
    <Shell.Root
      sidebar={
        <Shell.Sidebar header={<CommandPaletteTrigger onOpen={openSearch} />}>
          <Navigation.Root label="Acme">
            <Navigation.List>
              <Navigation.Item href="#findings" icon={conceptIcons.Finding} current>
                Findings
              </Navigation.Item>
            </Navigation.List>
          </Navigation.Root>
        </Shell.Sidebar>
      }
      header={
        <Shell.Header actions={<Button size="small">Compare</Button>}>
          <Breadcrumbs
            trail={[{ label: "Findings", href: "#findings" }]}
            current="Agents plan against the wrong end date"
          />
        </Shell.Header>
      }
    >
      <Shell.Main>
        <Reading>
          <p>The server ends the cycle a day later than the agent asked.</p>
        </Reading>
      </Shell.Main>
      <Shell.Pane label="Evidence">
        <Record label="Response">{'{ "id": "cyc_31" }'}</Record>
      </Shell.Pane>
    </Shell.Root>
  ),
  StandalonePage: (
    <StandalonePage>
      <Stack gap={5}>
        <Heading level={1} size={20}>
          Create a workspace
        </Heading>
        <TextField label="Name" name="name" />
      </Stack>
    </StandalonePage>
  ),
  Navigation: (
    <Navigation.Root label="Acme">
      <Navigation.List>
        <Navigation.Item href="#findings" icon={conceptIcons.Finding} count={8} current>
          Findings
        </Navigation.Item>
        <Navigation.Item href="#changes" icon={conceptIcons.Change}>
          Changes
        </Navigation.Item>
      </Navigation.List>
    </Navigation.Root>
  ),
  PageHeader: <PageHeader title="Runs" description="Every run in this workspace, newest first." />,
  Breadcrumbs: (
    <Breadcrumbs
      trail={[
        { label: "Plan the next cycle", href: "#investigation" },
        { label: "Findings", href: "#findings" },
      ]}
      current="Agents plan against an end date the server quietly changed"
    />
  ),
  Tabs: (
    <Tabs.Root defaultValue="summary">
      <Tabs.List>
        <Tabs.Tab value="summary">Summary</Tabs.Tab>
        <Tabs.Tab value="evidence">Evidence</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="summary">Agents believe the cycle ends when they asked.</Tabs.Panel>
      <Tabs.Panel value="evidence">Run 2: create_cycle stored 22 January.</Tabs.Panel>
    </Tabs.Root>
  ),
  Link: (
    <Link href="https://docs.example.com/runs" external>
      Guide to runs
    </Link>
  ),
  CommandPalette: (
    <CommandPalette
      open={open}
      onOpenChange={setOpen}
      label="Search"
      groups={[
        {
          label: "Go to",
          commands: [
            {
              id: "findings",
              label: "Findings",
              icon: conceptIcons.Finding,
              onSelect: goToFindings,
            },
          ],
        },
      ]}
    />
  ),
  CommandPaletteTrigger: (
    <ShortcutProvider>
      <CommandPaletteTrigger onOpen={openSearch} />
    </ShortcutProvider>
  ),
  Dialog: (
    <Dialog.Root>
      <Dialog.Trigger icon={conceptIcons.Comparison}>Compare after a change</Dialog.Trigger>
      <Dialog.Popup
        title="Compare after a change"
        description="Friction runs the scenario again against the changed system."
        onSubmit={start}
      >
        <TextField label="Name of the comparison" name="name" required />
        <Dialog.Actions>
          <Dialog.Close>Cancel</Dialog.Close>
          <Dialog.Submit>Start comparison</Dialog.Submit>
        </Dialog.Actions>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  Confirmation: (
    <Confirmation
      open={open}
      onOpenChange={setOpen}
      title="Delete this investigation?"
      description="Its 3 runs and their evidence go with it. You can’t undo this."
      confirm="Delete investigation"
      onConfirm={remove}
    />
  ),
  Picker: (
    <Dialog.Root>
      <Dialog.Trigger icon={icons.Plus}>Import a session</Dialog.Trigger>
      <Dialog.Popup
        title="Choose a session to import"
        description="You’ll review it before anything is saved."
      >
        <Picker.Root
          label="Search sessions"
          placeholder="Search sessions"
          value=""
          onValueChange={search}
          noMatches="No sessions match."
        >
          <Picker.Item
            href="#session-1"
            title="Plan the next cycle for the web team"
            description="Claude Code in ~/code/web, 2 hours ago"
            badge={<Badge>Imported</Badge>}
          />
        </Picker.Root>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  Popover: (
    <Popover.Root>
      <Popover.Trigger icon={icons.CircleHelp} label="What a baseline is" />
      <Popover.Popup
        title="Baseline"
        description="A reference point against which an experience is compared."
      />
    </Popover.Root>
  ),
  ShortcutProvider: (
    <ShortcutProvider>
      <Search />
    </ShortcutProvider>
  ),
  Table: (
    <Table.Root caption="Runs">
      <Table.Head>
        <Table.Row>
          <Table.Header>Run</Table.Header>
          <Table.Header align="end">Steps</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        <Table.Row>
          <Table.RowHeader href="#run-1">Run 1</Table.RowHeader>
          <Table.Cell align="end" numeric>
            18
          </Table.Cell>
        </Table.Row>
      </Table.Body>
    </Table.Root>
  ),
  FilterBar: (
    <FilterBar.Root
      label="Filters"
      onClear={clear}
      menu={
        <Menu.Popup>
          <Menu.Item onClick={addStrength}>Strength</Menu.Item>
        </Menu.Popup>
      }
    >
      <FilterBar.Filter field="Strength" value="Strong" onRemove={remove} />
    </FilterBar.Root>
  ),
  BeforeAfter: <BeforeAfter before={{ shown: 3, cameUp: 3 }} after={{ shown: 1, cameUp: 4 }} />,
  Badge: (
    <Badge tone="interpretation" tentative>
      Hypothesis
    </Badge>
  ),
  Figures: (
    <Text as="p" variant="supporting">
      <Count count={18} unit="step" plural="steps" /> in <Duration milliseconds={192_000} />,
      finished <Time value={new Date("2026-05-04T09:30:00Z")} shows="relative" />
    </Text>
  ),
  Properties: (
    <Properties.Root>
      <Properties.Item label="Workspace">Clean before each run</Properties.Item>
      <Properties.Item label="Most tool calls in a step">
        <Count count={20} unit="call" plural="calls" />
      </Properties.Item>
    </Properties.Root>
  ),
  Disclosure: (
    <Disclosure summary="Run configuration">
      <Text variant="supporting">Claude, with the browser tool, from a clean workspace.</Text>
    </Disclosure>
  ),
  Occurrences: (
    <Occurrences occurrences={[true, true, true, false, true]} unit="run" plural="runs" />
  ),
  Text: (
    <Stack gap={1}>
      <Heading level={2}>Agents plan against the wrong end date</Heading>
      <Text variant="supporting" numeric>
        Seen in 4 of 5 runs.
      </Text>
    </Stack>
  ),
  Layout: (
    <Stack gap={4}>
      <Reading>The server accepted a cycle that ends before it starts.</Reading>
      <Inline gap={2}>
        <Button>Compare after a change</Button>
        <Button emphasis="plain">Show the evidence</Button>
      </Inline>
    </Stack>
  ),
  Shortcut: <Shortcut keys="Mod+Shift+P" />,
  ScrollArea: (
    <ScrollArea label="Run 2’s steps">
      <ol>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </ScrollArea>
  ),
  Interpretation: (
    <Interpretation.Root>
      <Interpretation.Part title="Why it matters" level={3}>
        Nothing in the reply gave the agents a reason to check.
      </Interpretation.Part>
    </Interpretation.Root>
  ),
  Record: (
    <Record label="Response" origin={{ label: "R2 S15", name: "Run 2, step 15" }} format="json">
      {'{ "id": "cyc_31", "status": "draft" }'}
    </Record>
  ),
  Citation: (
    <Reading>
      The server quietly ended it on 12 January{" "}
      <Citation evidence={[{ label: "R2 S14", name: "Run 2, step 14", href: "#r2-s14" }]} />.
    </Reading>
  ),
  Actor: (
    <Actor kind="agent" name="Planner" configuration="Claude, with the issue tracker’s tools" />
  ),
  Timeline: (
    <Timeline.Root label="What happened">
      <Timeline.Message
        from="person"
        name="Developer"
        at={<Time value={new Date("2026-05-04T09:30:00Z")} />}
      >
        Plan the next cycle for the web team.
      </Timeline.Message>
      <Timeline.Entry href="#record-3" current attention at="+0:15">
        <Inline gap={3}>
          <Text variant="record">create_cycle</Text>
          <Status kind="attention">Failed</Status>
        </Inline>
      </Timeline.Entry>
      <Timeline.Message from="agent" name="Claude Code" at="+0:57">
        Cycle 31 is ready as a draft.
      </Timeline.Message>
    </Timeline.Root>
  ),
};
