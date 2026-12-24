/** How a card's preview differs from showing each documented story in one column. */
export interface Shown {
  /** Which stories to show, by export name, with other words to name them where a set needs them. */
  stories?: (string | [story: string, name: string])[];
  /** The narrowest a column can be, for stories that sit side by side. */
  column?: string;
  /** Pixels, for what opens over the page, whose size says nothing about its content's. */
  height?: number;
  width?: number;
  /** A component of the export's own to show, where every story needs something internal. */
  page?: string;
  /** Whether to press its button, for what only opens on demand. */
  pressed?: boolean;
  /** Whether the story reaches the preview's edges. */
  bleed?: boolean;
}

const [wide, narrow] = ["18rem", "13rem"];

/** Cards that leave stories out, such as those that repeat another, or lay them out. */
export const shown: { [card: string]: Shown } = {
  Actor: { stories: ["PersonOrAgent"] },
  Badge: {
    stories: ["Neutral", "Hypothesis", "Outcomes", "ImprovementOrRegression"],
    column: wide,
  },
  Breadcrumbs: { stories: ["FindingInItsInvestigation", "LongTrail", "Narrow"] },
  Button: {
    stories: [
      "Primary",
      "Secondary",
      "Plain",
      "Destructive",
      "WithIcon",
      "IconOnly",
      "IconOnlyWithShortcut",
      "Small",
      "Pending",
      "Disabled",
    ],
    column: narrow,
  },
  Checkbox: { stories: ["TurnedOnAndOff", "Several"], column: wide },
  Citation: { stories: ["InAStatement"] },
  Combobox: { stories: ["Search", "Invalid"], column: wide },
  CommandPalette: { stories: ["Open"], height: 560 },
  CommandPaletteTrigger: { stories: ["Playground"] },
  Confirmation: { stories: ["Delete"], height: 360 },
  CopyButton: { stories: ["CopyingARecord"] },
  Dialog: { stories: ["Open"], height: 576 },
  Disclosure: { stories: ["ShownAndHidden", "Open"] },
  Empty: {
    stories: ["NothingYet", "Experiences", "Investigations", "Changes", "NoResults", "Inline"],
    column: wide,
  },
  ErrorState: { stories: ["FailedToLoad", "NotFound", "Inline"], column: wide },
  FilterBar: { stories: ["Applied"] },
  FormSection: { stories: ["Settings"] },
  Icons: { stories: ["Usage"], bleed: true },
  Interpretation: {
    stories: [
      ["WhyItMatters", "An interpretation"],
      ["Playground", "A hypothesis"],
    ],
  },
  Layout: { column: wide },
  Link: { stories: ["WithinText"] },
  Loading: { column: wide },
  Materials: { bleed: true },
  Menu: { stories: ["Open"], height: 420 },
  Navigation: { stories: ["WorkspaceViews", "Help"], column: wide },
  Notice: { stories: ["Tones"] },
  NumberField: { stories: ["Timeout", "Limits", "Fractions", "Invalid"], column: wide },
  Occurrences: { stories: ["AcrossRuns"] },
  PageHeader: { stories: ["NameAndDescription", "WithFilters"] },
  Popover: { stories: ["Open"], height: 300 },
  Progress: { stories: ["Counted", "Percentage", "NotKnownYet", "SaidInWords"], column: wide },
  Properties: { column: wide },
  RadioGroup: { stories: ["RunsToRepeat", "UnavailableOption", "Disabled"], column: wide },
  Record: { stories: ["RequestAndResponse", "LongLine", "Json"] },
  ScrollArea: { stories: ["InAPanel"] },
  SecretField: { stories: ["ApiKey", "Token", "Disabled"], column: wide },
  Select: { stories: ["ChooseAScenario", "Invalid", "Disabled"], column: wide },
  Shell: { stories: ["Wide"], width: 1280, height: 640, bleed: true },
  Shortcut: {
    stories: [
      ["Playground", "Keys"],
      ["Decorative", "A single key"],
    ],
    column: wide,
  },
  ShortcutProvider: { page: "ShortcutsPage", height: 340, pressed: true },
  Status: { stories: ["InAnInvestigation", "Progressing"] },
  Switch: { stories: ["TurnedOnAndOff", "States"], column: wide },
  Table: { stories: ["FindingInEachRun", "Sorting", "Selection", "Loading", "NoRows"] },
  Tabs: { stories: ["ViewsOfAFinding", "Segmented"], column: wide },
  Text: { stories: ["Roles", "Headings"], column: wide },
  TextField: {
    stories: ["WithHint", "Multiline", "WithPrefix", "Invalid", "InvalidWithSuffix"],
    column: wide,
  },
  ToastProvider: { stories: ["Tones"], height: 360, pressed: true },
};
