import { Button, ShortcutProvider, useShortcut, useShortcuts } from "../src/index.ts";

function Page() {
  const { showAll } = useShortcuts();
  useShortcut("Mod+K", () => {}, { label: "Search" });
  useShortcut("Shift+Mod+F", () => {}, { label: "Filter findings" });
  return <Button onClick={showAll}>Keyboard shortcuts</Button>;
}

/** The list of shortcuts, whose stories all use the Shell's internal sidebar context. */
export function ShortcutsPage() {
  return (
    <ShortcutProvider>
      <Page />
    </ShortcutProvider>
  );
}
