export function escape(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function count(amount: number, noun: string) {
  return amount === 1 ? `1 ${noun}` : `${amount} ${noun}s`;
}

type RecordLink = { id: string; label: string };

export function recordButton({ id, label }: RecordLink) {
  return `<button popovertarget="record-${escape(id)}">${escape(label)}</button>`;
}

export function citation(id: string) {
  return recordButton({ id, label: id });
}
