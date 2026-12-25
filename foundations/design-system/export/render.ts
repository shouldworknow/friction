import { chromium, type Browser } from "playwright";

import type { Files } from "./files.ts";
import type { Preview } from "./previews.ts";

const page = (name: string) => `/${name}.html`;
const origin = "http://design-system.invalid";

/** The height each preview takes, once it has shown without an error. */
export async function heights(
  previews: ReadonlyMap<string, Preview>,
  files: Files,
  stylesheet: string,
): Promise<ReadonlyMap<string, number>> {
  const browser = await chromium.launch();
  try {
    const waiting = [...previews];
    const measured = new Map<string, number>();
    const measure = async () => {
      for (let next = waiting.pop(); next; next = waiting.pop()) {
        const [name, preview] = next;
        const html = framed(preview.html(preview.height ?? 0), stylesheet);
        measured.set(name, await show(browser, name, { ...preview, html }, files));
      }
    };
    await Promise.all(Array.from({ length: 6 }, measure));
    return measured;
  } finally {
    await browser.close();
  }
}

/** The preview as the artifact's page shows it, with the tokens and components loaded. */
function framed(html: string, stylesheet: string): string {
  const scripts = ["lib/react.production.js", "lib/react-dom.production.js", "bundle.js"];
  return html.replace(
    "<head>",
    `<head><style>${stylesheet}</style><link rel="stylesheet" href="/project/components/bundle.css">${scripts
      .map((file) => `<script src="/project/components/${file}"></script>`)
      .join("")}`,
  );
}

type Framed = Omit<Preview, "html"> & { html: string };

async function show(
  browser: Browser,
  name: string,
  { html, width = 860, height: given }: Framed,
  files: Files,
): Promise<number> {
  const tab = await browser.newPage({
    viewport: { width, height: 600 },
    reducedMotion: "reduce",
  });
  const errors: string[] = [];
  tab.on("pageerror", ({ message }) => errors.push(message));
  tab.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await tab.route(`${origin}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = path === page(name) ? html : files.get(path.slice(1));
    await route.fulfill(
      body === undefined
        ? { status: 404 }
        : { body: Buffer.from(body), contentType: contentType(path) },
    );
  });
  await tab.goto(origin + page(name));
  // What a preview opens by itself, such as toasts, opens within this.
  await tab.waitForTimeout(500);
  const { height, opened } = await tab.evaluate(() => {
    const boxes = [...document.querySelectorAll("body > :not(#root) *")].map((element) =>
      element.getBoundingClientRect(),
    );
    return {
      height: document.querySelector("#root")?.getBoundingClientRect().height ?? 0,
      // Regions that only assistive technologies hear take a pixel.
      opened: boxes.some((box) => box.width > 1 && box.height > 1),
    };
  });
  await tab.close();
  if (errors.length > 0) throw new Error(`${name}'s preview failed: ${errors[0]}`);
  if (opened && given === undefined) {
    throw new Error(`${name} opens over the page. Give its preview a height in export/shown.ts`);
  }
  return given ?? Math.ceil(height);
}

function contentType(path: string): string {
  const types: { [extension: string]: string } = {
    html: "text/html; charset=utf-8",
    css: "text/css",
    js: "text/javascript",
  };
  return types[path.split(".").at(-1) ?? ""] ?? "application/octet-stream";
}
