/** How a card's preview differs from showing each documented story in one column. */
export interface Shown {
  /** Documented stories to leave out, such as those that repeat another. */
  without?: string[];
  /**
   * Words to name stories with, where a set needs others. A `Playground`
   * repeats the rest, so it shows only when it's named here.
   */
  names?: { [story: string]: string };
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

/** Cards that leave stories out or lay them out, by name. */
export const shown: { [card: string]: Shown } = {
  Badge: { column: wide },
  Button: { column: narrow },
  Checkbox: { column: wide },
  Combobox: { without: ["Browse"], column: wide },
  CommandPalette: { without: ["SearchAndGo", "WithAShortcut", "SearchedElsewhere"], height: 560 },
  CommandPaletteTrigger: { without: ["InARail", "OnAMac"], names: { Playground: "In a sidebar" } },
  Confirmation: { without: ["UnderWay", "Failed"], height: 360 },
  CopyButton: { without: ["CannotCopy"] },
  Dialog: { without: ["CompareAfterAChange", "WithFields"], height: 576 },
  Disclosure: { without: ["FoundInPage"] },
  Empty: { without: ["WithoutAScene"], column: wide },
  ErrorState: { column: wide },
  FilterBar: { without: ["Filtering", "Adding"] },
  FormSection: { without: ["Narrow"] },
  Icons: { without: ["InAThemedRegion"], bleed: true },
  Interpretation: { names: { WhyItMatters: "An interpretation", Playground: "A hypothesis" } },
  Layout: { column: wide },
  Link: { without: ["WithoutARouter", "LeftToTheBrowser", "ThroughoutTheSystem"] },
  Loading: { column: wide },
  Materials: { bleed: true },
  Menu: {
    without: ["Actions", "WithoutIcons", "SortAndShow", "Places", "ShortcutsAndDelete"],
    height: 420,
  },
  Navigation: { without: ["InARail"], column: wide },
  NumberField: { column: wide },
  PageHeader: { without: ["AfterFollowingALink"] },
  Picker: { without: ["Loading", "NothingMatches"], height: 480 },
  Popover: { without: ["ExplainATerm"], height: 300 },
  Progress: { column: wide },
  Properties: { column: wide },
  RadioGroup: { column: wide },
  Record: { without: ["Long", "LongSingleLine", "JsonCutShort"] },
  ScrollArea: { without: ["Scrolled", "AList"] },
  SecretField: { column: wide },
  Select: { without: ["Open"], column: wide },
  Shell: {
    without: ["Medium", "Narrow", "ManyViews", "WithANotice", "WorkspaceMenu", "Shortcuts"],
    width: 1280,
    height: 640,
    bleed: true,
  },
  Shortcut: {
    without: ["OnWindows", "OnAMac"],
    names: { Playground: "Keys", Decorative: "A single key" },
    column: wide,
  },
  ShortcutProvider: { page: "ShortcutsPage", height: 340, pressed: true },
  Switch: { column: wide },
  Table: { without: ["RowLinks", "FromTheKeyboard", "SelectionFromTheKeyboard"] },
  Tabs: { without: ["KeyboardFocus", "Narrow"], column: wide },
  Text: { column: wide },
  TextField: { column: wide },
  ToastProvider: {
    without: ["AnError", "Undo", "Dismissed", "Stacked", "StackedFromTheKeyboard"],
    height: 360,
    pressed: true,
  },
};
