import { createHash } from "node:crypto";
import { HttpServerResponse as Response } from "effect/http";

const style = `
:root { color-scheme: light dark; font: 14px/1.5 system-ui, sans-serif; }
body { display: grid; min-height: 100vh; margin: 0; place-items: center; }
main { max-width: 26rem; padding: 2rem; }
h1 { margin: 0 0 0.25rem; font-size: 1.25rem; font-weight: 600; }
p { margin: 0 0 1rem; }
code { font: 13px/1.5 ui-monospace, monospace; }
`;

const allowedStyle = `'sha256-${createHash("sha256").update(style).digest("base64")}'`;

/** What every page tells the browser, with what the page itself may load. */
export const guarded = (policy: string) => ({
  "cache-control": "no-store",
  "content-security-policy": `${policy}; base-uri 'none'; frame-ancestors 'none'`,
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
});

const headers = guarded(`default-src 'none'; style-src ${allowedStyle}; form-action 'none'`);

interface PlainPage {
  title: string;
  status?: number;
  /** Trusted markup, never anything a request or a Record holds. */
  body: string;
  /**
   * Goes on to Friction's first page. A redirect wouldn't work, because it would still count as
   * coming from the file that opened the link, and the browser would keep the new cookie back.
   */
  goesOn?: boolean;
}

/** A page for when the application itself can't be shown. It depends on nothing else. */
export function plainPage({ title, status = 200, body, goesOn = false }: PlainPage) {
  const refresh = goesOn ? '<meta http-equiv="refresh" content="0;url=/">' : "";
  return Response.text(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>${refresh}<style>${style}</style></head><body><main><h1>${title}</h1>${body}</main></body></html>`,
    { status, contentType: "text/html; charset=utf-8", headers },
  );
}
