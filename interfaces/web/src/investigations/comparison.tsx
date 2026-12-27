import {
  BeforeAfter,
  Heading,
  Interpretation,
  Notice,
  Reading,
  Shell,
  Stack,
  Table,
  Tabs,
  Text,
} from "@friction/design-system";
import { useNavigate } from "@tanstack/react-router";
import type { Comparison, Difference, Investigation } from "../../contract.ts";
import { paths } from "../paths.ts";
import { figure } from "../sources/words.ts";
import { type Citations, Claims, Explanation, Paragraphs } from "./claims.tsx";
import {
  citingIn,
  citingInTab,
  type DifferencesTab,
  differencesTabs,
  openedTab,
} from "./comparing.ts";
import { AskAgain } from "./course.tsx";
import { EvidencePane } from "./evidence-pane.tsx";
import { openedEvidence, type Opening } from "./evidence.ts";
import { InFull } from "./in-full.tsx";
import { FailedCalls, SourceRow } from "./source-row.tsx";
import { whatIsGone } from "./words.ts";

interface ComparedProps {
  workspace: string;
  investigation: Investigation;
  comparison: Comparison;
  opening: Opening & { tab?: string };
}

/** What a change did, for better and for worse, beside the Records that show it. */
export function Compared({ workspace, investigation, comparison, opening }: ComparedProps) {
  const navigate = useNavigate();
  const tabs = differencesTabs(comparison);
  const value = openedTab(comparison, opening.tab);
  const at = (tab: string) => paths.tab(workspace, investigation.id, tab);
  const citing = citingInTab(comparison, opening.tab);
  const where = { investigation, path: at(value), open: openedEvidence(citing, opening) };
  return (
    <>
      <Shell.Main>
        <Stack gap={5}>
          <InFull name={comparison.change} />
          <Tabs.Root
            value={value}
            onValueChange={(tab) => void navigate({ to: at(tab), replace: true })}
          >
            <Tabs.List aria-label="What the change did">
              {tabs.map(({ label, differences, ...tab }) => (
                <Tabs.Tab key={tab.value} {...tab} count={differences.length}>
                  {label}
                </Tabs.Tab>
              ))}
              <Tabs.Tab value="sources">Sources</Tabs.Tab>
            </Tabs.List>
            {tabs.map((tab) => (
              <Tabs.Panel key={tab.value} value={tab.value}>
                <Differences tab={tab} workspace={workspace} {...where} />
              </Tabs.Panel>
            ))}
            <Tabs.Panel value="sources">
              <SourcesCompared
                workspace={workspace}
                investigation={investigation}
                comparison={comparison}
              />
            </Tabs.Panel>
          </Tabs.Root>
        </Stack>
      </Shell.Main>
      {where.open && (
        <EvidencePane
          workspace={workspace}
          investigation={investigation}
          citing={citing}
          path={where.path}
          open={where.open}
        />
      )}
    </>
  );
}

interface DifferencesProps extends Citations {
  workspace: string;
  tab: DifferencesTab;
}

function Differences({ tab: { change, differences }, ...about }: DifferencesProps) {
  if (differences.length === 0)
    return (
      <Stack gap={2}>
        <Heading level={2} size={16}>
          {change === "better" ? "No improvements" : "No regressions"}
        </Heading>
        <Text variant="supporting" as="p">
          Nothing that got {change} seemed worth your attention.
        </Text>
      </Stack>
    );
  return (
    <Stack gap={10}>
      {differences.map((difference) => (
        <OneDifference key={difference.title} difference={difference} {...about} />
      ))}
    </Stack>
  );
}

interface OneDifferenceProps extends Citations {
  workspace: string;
  difference: Difference;
}

/** What differs and in how many Sources, apart from what the analyst makes of it. */
function OneDifference({ workspace, difference, ...where }: OneDifferenceProps) {
  const { effect, title, before, after, whatHappened, wasItTheChange, whatWouldSettleIt } =
    difference;
  const gone = whatIsGone(citingIn([difference]), where.investigation, "this comparison");
  return (
    <Stack gap={6}>
      <Stack as="section" gap={3}>
        <Stack gap={2}>
          <Heading level={2} size={16}>
            {title}
          </Heading>
          <BeforeAfter before={before} after={after} />
        </Stack>
        {gone && <Notice title={gone.title}>{gone.meaning}</Notice>}
        <Reading>
          <Claims claims={whatHappened} {...where} />
        </Reading>
      </Stack>
      <Reading>
        <Interpretation.Root>
          <Interpretation.Part
            title={effect === "unchanged" ? "Why nothing changed" : "Was it the change?"}
            level={3}
          >
            <Explanation cited={wasItTheChange.cited} {...where}>
              {wasItTheChange.explanation}
            </Explanation>
          </Interpretation.Part>
        </Interpretation.Root>
      </Reading>
      {whatWouldSettleIt !== null && (
        <Reading>
          <Notice
            title="What would settle it"
            action={
              <AskAgain workspace={workspace} investigation={where.investigation}>
                Compare with other sources
              </AskAgain>
            }
          >
            <Paragraphs>{whatWouldSettleIt}</Paragraphs>
          </Notice>
        </Reading>
      )}
    </Stack>
  );
}

type SourcesComparedProps = Omit<ComparedProps, "opening">;

/** Every Source on both sides, with what happened in it where the Finding could have shown. */
export function SourcesCompared({ comparison, ...where }: SourcesComparedProps) {
  const [answer] = comparison.differences;
  return (
    <Stack gap={8}>
      <OneSide after answer={answer} {...where} />
      <Stack gap={2}>
        <OneSide after={false} answer={answer} {...where} />
        {comparison.baselineRemoved > 0 && (
          <Text variant="supporting" as="p">
            {figure(comparison.baselineRemoved)} more had been removed before this comparison.
          </Text>
        )}
      </Stack>
    </Stack>
  );
}

interface OneSideProps extends Omit<SourcesComparedProps, "comparison"> {
  after: boolean;
  /** What the change did to the Finding, once that is known. */
  answer: Difference | undefined;
}

function OneSide({ workspace, investigation, after, answer }: OneSideProps) {
  const numbered = investigation.sources
    .map((source, index) => ({ ...source, number: index + 1 }))
    .filter(({ afterChange }) => afterChange === after);
  return (
    <Table.Root
      caption={`${figure(numbered.length)} from ${after ? "after the change" : "before"}`}
      flush
    >
      <Table.Head>
        <Table.Row>
          <Table.Header>Source</Table.Header>
          <Table.Header>Agent</Table.Header>
          <Table.Header>{answer?.situation ?? "Failed MCP calls"}</Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {numbered.map(({ id, summary, number }) => (
          <SourceRow key={id} workspace={workspace} number={number} source={summary}>
            {answer ? (
              <NoteOn number={number} answer={answer} />
            ) : (
              summary && <FailedCalls {...summary} />
            )}
          </SourceRow>
        ))}
      </Table.Body>
    </Table.Root>
  );
}

const NoteOn = ({ number, answer }: { number: number; answer: Difference }) =>
  answer.sources.find(({ source }) => source === number)?.note ?? (
    <Text variant="supporting">Didn’t come up</Text>
  );
