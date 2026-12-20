export const teamId = "platform";
const team = { id: teamId, name: "Platform" } as const;

const projects = [
  {
    id: "onboarding",
    teamId,
    name: "Onboarding redesign",
    description:
      "Let new customers set up their workspace, invite colleagues and import their first shipments without help from Customer Success. We're targeting a public launch on June 1. Customization and advanced import options can follow the initial self-service release.",
  },
  {
    id: "reporting",
    teamId,
    name: "Reporting improvements",
    description:
      "Customers rely on Harbor for monthly reporting. Improve export accuracy, support additional formats and give customers more control over report contents.",
  },
  {
    id: "reliability",
    teamId,
    name: "Platform reliability",
    description:
      "Reduce recurring production incidents and improve detection and recovery. Recent incidents have mostly involved background processing and communication with external carriers.",
  },
  {
    id: "devex",
    teamId,
    name: "Developer experience",
    description:
      "Reduce the time engineers spend waiting for builds, setting up local environments and diagnosing test failures.",
  },
] as const;

export const statuses = ["backlog", "todo", "in_progress", "done"] as const;

export type IssueStatus = (typeof statuses)[number];

type SeedIssue = {
  number: number;
  projectId: (typeof projects)[number]["id"] | null;
  priority: "low" | "medium" | "high" | "urgent";
  estimate: number;
  title: string;
  description: string;
} & (
  | { status: "in_progress"; remainingEstimate: number }
  | { status: Exclude<IssueStatus, "in_progress">; remainingEstimate?: never }
);

function issue(input: SeedIssue) {
  const { number, projectId, status, priority, estimate, title, description } = input;
  return {
    id: `PLT-${number}`,
    teamId,
    projectId,
    status,
    priority,
    estimate,
    remainingEstimate: status === "done" ? 0 : (input.remainingEstimate ?? estimate),
    title,
    description,
  };
}

const issues = [
  issue({
    number: 11,
    projectId: "onboarding",
    status: "done",
    priority: "high",
    estimate: 8,
    title: "Create workspace setup wizard",
    description: "Walk new administrators through naming their workspace and selecting a timezone.",
  }),
  issue({
    number: 13,
    projectId: "reliability",
    status: "done",
    priority: "high",
    estimate: 8,
    title: "Add carrier webhook processing",
    description: "Accept delivery updates from carriers and attach them to matching shipments.",
  }),
  issue({
    number: 15,
    projectId: "reporting",
    status: "done",
    priority: "medium",
    estimate: 5,
    title: "Introduce configurable report columns",
    description: "Let dispatchers pick and reorder columns in the delivery report.",
  }),
  issue({
    number: 16,
    projectId: "onboarding",
    status: "done",
    priority: "high",
    estimate: 8,
    title: "Send workspace invitations",
    description:
      "Email invitation links that expire after seven days and let recipients join the workspace.",
  }),
  issue({
    number: 17,
    projectId: "devex",
    status: "done",
    priority: "medium",
    estimate: 3,
    title: "Seed local shipment data",
    description: "Provide sample carriers and shipments for engineers setting up Harbor locally.",
  }),
  issue({
    number: 18,
    projectId: "reporting",
    status: "done",
    priority: "high",
    estimate: 8,
    title: "Build CSV export for delivery reports",
    description: "Allow customers to download the results of their current report as a CSV file.",
  }),

  issue({
    number: 19,
    projectId: "onboarding",
    status: "done",
    priority: "high",
    estimate: 13,
    title: "Implement CSV shipment import",
    description:
      "Read shipment reference numbers, destinations and expected delivery dates from uploaded files.",
  }),
  issue({
    number: 20,
    projectId: "reliability",
    status: "done",
    priority: "high",
    estimate: 8,
    title: "Move carrier updates to background jobs",
    description:
      "Acknowledge carrier requests immediately and process their payloads asynchronously.",
  }),
  issue({
    number: 21,
    projectId: "reporting",
    status: "done",
    priority: "medium",
    estimate: 3,
    title: "Fix CSV escaping for customer names",
    description:
      "Quote customer names containing commas or double quotes so spreadsheet columns stay aligned.",
  }),
  issue({
    number: 22,
    projectId: "devex",
    status: "done",
    priority: "low",
    estimate: 3,
    title: "Document the carrier simulator",
    description: "Explain how to trigger late deliveries and returns in local development.",
  }),
  issue({
    number: 24,
    projectId: "reliability",
    status: "done",
    priority: "medium",
    estimate: 5,
    title: "Add background job metrics",
    description: "Record queue depth and processing latency by queue for the operations dashboard.",
  }),
  issue({
    number: 26,
    projectId: "onboarding",
    status: "done",
    priority: "high",
    estimate: 8,
    title: "Connect the wizard to shipment import",
    description:
      "Offer the import step immediately after inviting colleagues and show the number of shipments created.",
  }),

  issue({
    number: 27,
    projectId: "onboarding",
    status: "done",
    priority: "high",
    estimate: 5,
    title: "Add a sample shipment file",
    description:
      "Provide a downloadable CSV template with examples of supported dates and destinations.",
  }),
  issue({
    number: 28,
    projectId: "reporting",
    status: "done",
    priority: "medium",
    estimate: 5,
    title: "Filter reports by destination",
    description: "Allow dispatchers to narrow delivery reports to selected destination countries.",
  }),
  issue({
    number: 29,
    projectId: "reliability",
    status: "done",
    priority: "high",
    estimate: 3,
    title: "Set carrier request timeouts",
    description: "Stop a slow carrier endpoint from tying up a worker indefinitely.",
  }),
  issue({
    number: 30,
    projectId: "devex",
    status: "done",
    priority: "low",
    estimate: 2,
    title: "Publish test failure artifacts",
    description:
      "Keep browser traces for failing shipment tests so engineers can inspect CI failures.",
  }),
  issue({
    number: 31,
    projectId: "onboarding",
    status: "done",
    priority: "high",
    estimate: 5,
    title: "Support resending invitations",
    description: "Let workspace administrators resend pending invitations from the team page.",
  }),
  issue({
    number: 33,
    projectId: "reporting",
    status: "done",
    priority: "medium",
    estimate: 5,
    title: "Display delivery times in the workspace timezone",
    description: "Use the workspace timezone throughout the dashboard and report preview.",
  }),

  issue({
    number: 32,
    projectId: "reliability",
    status: "in_progress",
    priority: "high",
    estimate: 5,
    remainingEstimate: 3,
    title: "Prevent duplicate carrier webhook processing",
    description:
      "Two incidents last month resulted in duplicate delivery notifications. We've started implementing idempotent webhook processing. We still need to handle concurrent deliveries and add integration tests.",
  }),
  issue({
    number: 35,
    projectId: "devex",
    status: "backlog",
    priority: "medium",
    estimate: 3,
    title: "Stabilize flaky shipment integration tests",
    description:
      "Tests occasionally read a shipment before its background job finishes. Wait for the update instead of relying on a fixed delay.",
  }),
  issue({
    number: 37,
    projectId: "reporting",
    status: "backlog",
    priority: "medium",
    estimate: 3,
    title: "Preserve column ordering in CSV exports",
    description:
      "Downloads revert to the default column order. Northwind Freight imports these files into a fixed spreadsheet template. Customer Success promised a fix before the end of May.",
  }),
  issue({
    number: 39,
    projectId: null,
    status: "backlog",
    priority: "high",
    estimate: 5,
    title: "Exported timestamps use the wrong timezone",
    description:
      "Acme Logistics and Northwind Freight reported that delivery timestamps in downloaded CSV files are in UTC while the dashboard uses the workspace timezone. This causes discrepancies during monthly reconciliation. Customer Success promised both customers a fix before the end of May.",
  }),
  issue({
    number: 41,
    projectId: "onboarding",
    status: "in_progress",
    priority: "high",
    estimate: 3,
    remainingEstimate: 2,
    title: "Handle expired invitation links",
    description:
      "Expired links lead to a generic error page. We've added expiry detection. Let recipients request a fresh invitation before the self-service launch.",
  }),
  issue({
    number: 43,
    projectId: "reliability",
    status: "backlog",
    priority: "high",
    estimate: 3,
    title: "Alert on stalled background jobs",
    description:
      "Support discovered two stalled queues before engineering did. Page the on-call engineer when a growing queue stops processing jobs.",
  }),
  issue({
    number: 44,
    projectId: "devex",
    status: "backlog",
    priority: "medium",
    estimate: 2,
    title: "Cache dependencies in CI",
    description:
      "Reuse installed dependencies while the lockfile is unchanged to shorten pull request checks.",
  }),
  issue({
    number: 45,
    projectId: "onboarding",
    status: "todo",
    priority: "high",
    estimate: 5,
    title: "Resume interrupted workspace setup",
    description:
      "Closing the browser halfway through setup currently leaves the workspace inaccessible without help from Support. Restore the last completed step on sign-in before launch.",
  }),
  issue({
    number: 46,
    projectId: "reporting",
    status: "in_progress",
    priority: "high",
    estimate: 5,
    remainingEstimate: 2,
    title: "Save custom report filters",
    description:
      "The backend is complete. Frontend work has started, but we're waiting for Design to confirm how saved filters should be organized. The next design review is scheduled for May 26.",
  }),
  issue({
    number: 47,
    projectId: "reliability",
    status: "backlog",
    priority: "medium",
    estimate: 5,
    title: "Retry transient carrier API failures",
    description:
      "Short carrier outages currently leave shipments missing tracking updates until the next scheduled sync. Retry transient errors with backoff.",
  }),
  issue({
    number: 48,
    projectId: "onboarding",
    status: "backlog",
    priority: "high",
    estimate: 5,
    title: "Validate shipment imports before submission",
    description:
      "A malformed row can leave a partly imported workspace that needs manual cleanup. For launch, check required fields and dates before creating any shipments.",
  }),
  issue({
    number: 49,
    projectId: "reporting",
    status: "backlog",
    priority: "medium",
    estimate: 8,
    title: "Schedule weekly email reports",
    description:
      "Allow operations leads to receive a weekly delivery summary without signing in to generate it.",
  }),
  issue({
    number: 50,
    projectId: null,
    status: "backlog",
    priority: "low",
    estimate: 1,
    title: "Correct spelling errors in notification emails",
    description:
      "Fix the misspelling of recipient in the failed delivery and return notification templates.",
  }),
  issue({
    number: 51,
    projectId: "devex",
    status: "backlog",
    priority: "low",
    estimate: 3,
    title: "Simplify local database setup",
    description:
      "Combine database creation, migrations and sample data loading into one command for new engineers.",
  }),
  issue({
    number: 52,
    projectId: "onboarding",
    status: "backlog",
    priority: "medium",
    estimate: 3,
    title: "Show actionable errors when setup fails",
    description:
      "Three of five onboarding trial participants needed help from Customer Success after a generic setup error. Explain what went wrong and how to continue before opening self-service onboarding to all customers.",
  }),
  issue({
    number: 53,
    projectId: "reliability",
    status: "backlog",
    priority: "medium",
    estimate: 2,
    title: "Improve database connection monitoring",
    description:
      "Show how long workers wait for a connection alongside the existing database utilization chart.",
  }),
  issue({
    number: 54,
    projectId: "reporting",
    status: "backlog",
    priority: "medium",
    estimate: 5,
    title: "Export reports as PDF",
    description:
      "Provide printable delivery summaries with customer branding and page numbers for monthly reviews.",
  }),
  issue({
    number: 55,
    projectId: "onboarding",
    status: "backlog",
    priority: "low",
    estimate: 3,
    title: "Allow workspace logo customization",
    description:
      "Let administrators upload a logo during setup. The default Harbor logo is sufficient for the first release.",
  }),
  issue({
    number: 56,
    projectId: null,
    status: "backlog",
    priority: "medium",
    estimate: 3,
    title: "Support longer shipment reference numbers",
    description:
      "A new partner uses 48-character references. Increase the limit from 32 characters and check narrow table layouts.",
  }),
  issue({
    number: 58,
    projectId: "onboarding",
    status: "backlog",
    priority: "medium",
    estimate: 8,
    title: "Support importing shipments from Excel",
    description:
      "Several prospective customers maintain their shipment records in Excel. The initial release supports CSV imports. We'd like to support Excel directly in a subsequent release.",
  }),
  issue({
    number: 59,
    projectId: "reliability",
    status: "backlog",
    priority: "medium",
    estimate: 8,
    title: "Automate recovery of failed imports",
    description:
      "Resume large imports after worker restarts without making customers upload their files again.",
  }),
  issue({
    number: 60,
    projectId: "reporting",
    status: "backlog",
    priority: "high",
    estimate: 3,
    title: "Include delivery exceptions in reports",
    description:
      "Dispatchers need to distinguish failed delivery attempts from shipments that are still in transit in the monthly report.",
  }),
  issue({
    number: 61,
    projectId: "onboarding",
    status: "backlog",
    priority: "medium",
    estimate: 3,
    title: "Add onboarding completion analytics",
    description:
      "Measure where administrators leave the setup wizard so we can prioritize improvements after launch.",
  }),
  issue({
    number: 62,
    projectId: "devex",
    status: "backlog",
    priority: "low",
    estimate: 5,
    title: "Upgrade the internal testing framework",
    description:
      "Migrate the shared test helpers to the newer version to restore compatibility with the editor extension.",
  }),
  issue({
    number: 63,
    projectId: "reliability",
    status: "backlog",
    priority: "low",
    estimate: 2,
    title: "Document incident recovery procedures",
    description:
      "Write down how to drain a stuck queue and verify that carrier updates have caught up.",
  }),
  issue({
    number: 64,
    projectId: "reporting",
    status: "backlog",
    priority: "low",
    estimate: 3,
    title: "Improve report preview performance",
    description:
      "Large customers wait several seconds after rearranging columns. Avoid recalculating totals when only the layout changes.",
  }),
  issue({
    number: 65,
    projectId: null,
    status: "backlog",
    priority: "medium",
    estimate: 2,
    title: "Investigate slow customer search",
    description:
      "Support reports long waits when searching by partial customer names. Measure query times on large workspaces.",
  }),
  issue({
    number: 66,
    projectId: "onboarding",
    status: "backlog",
    priority: "low",
    estimate: 5,
    title: "Add a guided tour of the dashboard",
    description:
      "Offer a short walkthrough after setup. Customer Success can provide a recorded demo for the first release.",
  }),
  issue({
    number: 67,
    projectId: null,
    status: "backlog",
    priority: "low",
    estimate: 1,
    title: "Update the privacy policy link",
    description:
      "Point the settings footer at the new privacy page before the old redirect expires in July.",
  }),
] as const;

export type Cycle = {
  id: string;
  teamId: string;
  name: string;
  startDate: string;
  endDate: string;
  status: "completed" | "active" | "draft";
  issueIds: string[];
};

const seededCycles = [
  {
    number: 11,
    startDate: "2027-04-05",
    endDate: "2027-04-16",
    status: "completed",
    issueIds: ["PLT-11", "PLT-13", "PLT-15", "PLT-16", "PLT-17", "PLT-18"],
  },
  {
    number: 12,
    startDate: "2027-04-19",
    endDate: "2027-04-30",
    status: "completed",
    issueIds: ["PLT-19", "PLT-20", "PLT-21", "PLT-22", "PLT-24", "PLT-26"],
  },
  {
    number: 13,
    startDate: "2027-05-03",
    endDate: "2027-05-14",
    status: "active",
    issueIds: [
      "PLT-27",
      "PLT-28",
      "PLT-29",
      "PLT-30",
      "PLT-31",
      "PLT-33",
      "PLT-32",
      "PLT-41",
      "PLT-45",
      "PLT-46",
    ],
  },
] as const;

export const firstDraftNumber = Math.max(...seededCycles.map((cycle) => cycle.number)) + 1;

export function createState() {
  const cycles: Cycle[] = seededCycles.map(({ number, startDate, endDate, status, issueIds }) => ({
    id: `cycle-${number}`,
    teamId,
    name: `Cycle ${number}`,
    startDate,
    endDate,
    status,
    issueIds: [...issueIds],
  }));
  return {
    team: { ...team },
    projects: structuredClone(projects),
    cycles,
    issues: structuredClone(issues),
  };
}
