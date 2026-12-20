import base from "@pandacss/preset-base";

import { ancestors, isNode, keyName } from "./nodes.ts";

// Panda's utility groups for arranging elements, rather than styling them.
const layoutGroups = new Set([
  "Display",
  "Position",
  "Flex Layout",
  "Grid Layout",
  "Padding",
  "Margin",
  "Width",
  "Height",
  "Container",
]);
// Layout properties outside those groups, or that Panda has no utility for.
const layoutCss = [
  "boxSizing",
  "isolation",
  "zIndex",
  "aspectRatio",
  "flexFlow",
  "flexWrap",
  "gridArea",
  "gridTemplate",
  "gridTemplateAreas",
  "justifyItems",
  "justifySelf",
  "order",
  "overflow",
  "overflowX",
  "overflowY",
  "placeContent",
  "placeItems",
  "placeSelf",
];

// Panda's Scroll group also holds scrollbar colors, so only these prefixes.
const scrollOffset = /^scroll(Margin|Padding)/u;

/**
 * Layout properties by name, with Panda's shorthands such as `px`. Breakpoint
 * keys, once the design system defines breakpoints, will need allowing too.
 */
export const layoutProperties: ReadonlySet<string> = new Set([
  ...Object.entries(base.utilities ?? {}).flatMap(([name, utility]) =>
    (utility?.group !== undefined && layoutGroups.has(utility.group)) || scrollOffset.test(name)
      ? [name, ...[utility?.shorthand ?? []].flat()]
      : [],
  ),
  ...layoutCss,
]);

const advice = "Features only arrange components; add presentation to the design system.";
const uncheckable = "The rule can only check styles written out in place.";

/** Why a property in a feature's css() call isn't layout, if it isn't. */
export function checkStyleProperty(property: Property): string | undefined {
  if (!inCss(property)) return undefined;
  const name = keyName(property);
  if (name === undefined)
    return property.computed === true ? `Write style keys literally. ${uncheckable}` : undefined;
  // Conditions, selectors and at-rules nest layout properties.
  if (/^[_&@[:]/u.test(name) || name === "base" || layoutProperties.has(name)) return undefined;
  return `${name} isn't a layout property. ${advice}`;
}

/**
 * Why a feature's call defines styles it shouldn't, or styles the rule can't
 * check, if it does.
 */
export function checkCall(call: Call): string | undefined {
  const name = calleeName(call.callee);
  if (name === "cva" || name === "sva")
    return `Use css() with layout properties instead of ${name}(). ${advice}`;
  if (
    name === "css" &&
    !call.arguments.every((node) => isNode(node) && node.type === "ObjectExpression")
  )
    return `Write feature styles inline in css(). ${uncheckable}`;
  return undefined;
}

/** Why a spread in a feature's css() call hides styles, if it does. */
export function checkSpread(spread: Spread): string | undefined {
  if (!isNode(spread.parent) || spread.parent.type !== "ObjectExpression" || !inCss(spread))
    return undefined;
  return `Write feature styles inline in css() instead of spreading them. ${uncheckable}`;
}

/** Why a JSX attribute styles an element inline, if it does. */
export function checkAttribute(attribute: Attribute): string | undefined {
  if (!isNode(attribute.name) || attribute.name["name"] !== "style") return undefined;
  return `Use a layout component or css() with layout properties instead of style. ${advice}`;
}

type Property = { key: unknown; computed?: unknown; parent?: unknown };
type Call = { callee: unknown; arguments: readonly unknown[] };
type Spread = { parent?: unknown };
type Attribute = { name: unknown };

/** Reports styles in feature code that go beyond arranging components. */
export function featureStyles<
  VisitedProperty extends Property,
  VisitedCall extends Call,
  VisitedSpread extends Spread,
  VisitedAttribute extends Attribute,
>(
  report: (
    node: VisitedProperty | VisitedCall | VisitedSpread | VisitedAttribute,
    message: string,
  ) => void,
) {
  const reportIf = (
    node: VisitedProperty | VisitedCall | VisitedSpread | VisitedAttribute,
    message?: string,
  ) => {
    if (message !== undefined) report(node, message);
  };
  return {
    Property(node: VisitedProperty) {
      reportIf(node, checkStyleProperty(node));
    },
    CallExpression(node: VisitedCall) {
      reportIf(node, checkCall(node));
    },
    SpreadElement(node: VisitedSpread) {
      reportIf(node, checkSpread(node));
    },
    JSXAttribute(node: VisitedAttribute) {
      reportIf(node, checkAttribute(node));
    },
  };
}

// Whether a property is in the arguments of the nearest call, css() or css.raw().
function inCss(property: { parent?: unknown }): boolean {
  for (const node of ancestors(property)) {
    if (node.type === "CallExpression") return calleeName(node["callee"]) === "css";
  }
  return false;
}

// The function a callee names: `css` for css(), css.raw() and P.css().
function calleeName(callee: unknown): string | undefined {
  if (!isNode(callee)) return undefined;
  if (callee.type === "MemberExpression") {
    const name = calleeName(callee["property"]);
    return name === "raw" ? calleeName(callee["object"]) : name;
  }
  return callee.type === "Identifier" && typeof callee["name"] === "string"
    ? callee["name"]
    : undefined;
}
