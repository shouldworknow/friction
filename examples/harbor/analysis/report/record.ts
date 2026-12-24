import type { AnalysisInput } from "@friction/analysis";
import { evidenceText } from "../harbor.ts";
import { requestId } from "../record-links.ts";
import { escape } from "./html.ts";

type Records = AnalysisInput["records"];

export function renderRecord(id: string, records: Records) {
  const target = `record-${escape(id)}`;

  return `<aside popover id="${target}">
  <header>
    <strong>${escape(id)}</strong>
    <button popovertargetaction="hide" popovertarget="${target}">Close</button>
  </header>
  <pre>${escape(evidenceText(records, id))}</pre>
  ${renderRequestSettings(id, records)}
</aside>`;
}

function renderRequestSettings(id: string, records: Records) {
  const request = requestId(records, id);
  if (!request) return "";

  if (!Object.hasOwn(records, request)) {
    return `<p>Request settings unavailable · ${escape(request)}</p>`;
  }

  return `<details><summary>Request settings · ${escape(request)}</summary>
    <pre>${escape(evidenceText(records, request))}</pre></details>`;
}
