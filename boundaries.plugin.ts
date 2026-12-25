import { normalizeConfig } from "@boundaries/config";
import { describeDependency, evaluateDependency } from "@boundaries/policies";
import { resolve } from "eslint-import-resolver-typescript";
import { definePlugin, defineRule, type ESTree, type Context } from "vite-plus/lint/plugins";
import { dependencyOptions, settings } from "./boundaries.config.ts";

const config = normalizeConfig(
  {
    settings,
    rules: { "boundaries/dependencies": ["error", dependencyOptions] },
  },
  { rootPath: process.cwd() },
).value;

function evaluateExport(from: string, source: string, kind: "type" | "value") {
  const path = resolve(source, from, settings["import/resolver"].typescript).path;
  const dependency = describeDependency(config.settings, {
    from,
    source,
    ...(path ? { to: path } : {}),
    kind,
    nodeKind: "export",
  });
  const rule = config.rules.dependencies;
  if (!rule) throw new Error("Missing boundary policies.");
  return evaluateDependency(config.settings, rule.options, dependency);
}

// These expressions preserve the referenced binding. Calls and functions do not.
function unwrap(node: ESTree.Node): ESTree.Node {
  if (node.type === "AwaitExpression") return unwrap(node.argument);
  if (node.type === "TSTypeReference") return unwrap(node.typeName);
  if (
    node.type === "TSNonNullExpression" ||
    node.type === "TSAsExpression" ||
    node.type === "TSSatisfiesExpression" ||
    node.type === "TSInstantiationExpression" ||
    node.type === "ChainExpression" ||
    node.type === "ParenthesizedExpression"
  )
    return unwrap(node.expression);
  return node;
}

function localBinding(expression: ESTree.Node) {
  if (expression.type === "MemberExpression") return unwrap(expression.object);
  if (expression.type === "TSQualifiedName") return expression.left;
  return expression;
}

function definitionOf(context: Context, local: ESTree.Node) {
  if (local.type !== "Identifier") return undefined;
  const scope = context.sourceCode.getScope(local);
  return scope.references.find((ref) => ref.identifier === local)?.resolved?.defs[0];
}

// A rest binding keeps the namespace. Only a named property selects a member.
function selectionDepth(binding: ESTree.Node) {
  let depth = 0;
  for (let node = binding.parent; node && node.type !== "VariableDeclarator"; node = node.parent) {
    if (node.type === "Property") depth++;
  }
  return depth;
}

function constantAlias(definition: NonNullable<ReturnType<typeof definitionOf>>) {
  const { parent, node } = definition;
  if (parent?.type !== "VariableDeclaration" || parent.kind !== "const") return undefined;
  if (node.type !== "VariableDeclarator" || !node.init) return undefined;
  if (node.id.type !== "Identifier" && node.id.type !== "ObjectPattern") return undefined;
  return { expression: unwrap(node.init), depth: selectionDepth(definition.name) };
}

function dynamicNamespace(node: ESTree.Node) {
  if (node.type !== "ImportExpression") return undefined;
  const { source } = node;
  return source.type === "Literal" && typeof source.value === "string" ? source.value : undefined;
}

// Follows an exported expression through local constants to the module it was imported from.
function importedSource(context: Context, exported: ESTree.Node, depth: number) {
  let expression = unwrap(exported);
  let selections = depth;
  const visited = new Set<ESTree.Node>();

  while (!visited.has(expression)) {
    visited.add(expression);

    const binding = localBinding(expression);
    if (binding !== expression) selections++;
    // One selection names a namespace export. Further selections read its properties.
    if (selections > 1) return undefined;

    const definition = definitionOf(context, binding);
    if (!definition) return dynamicNamespace(binding);

    if (definition.parent?.type === "ImportDeclaration") {
      // Only namespace members name exports. A value like fn.name is ordinary metadata.
      const isNamespace = definition.node.type === "ImportNamespaceSpecifier";
      return selections && !isNamespace ? undefined : definition.parent.source.value;
    }

    const alias = constantAlias(definition);
    if (!alias) return undefined;
    expression = alias.expression;
    selections += alias.depth;
  }

  return undefined;
}

// Boundaries sees the original import, but a later local export has no module
// specifier. Check the original dependency again as an export.
const reexports = defineRule({
  create(context) {
    function check(node: ESTree.Node | null, kind: "type" | "value", depth = 0) {
      if (!node) return;
      const source = importedSource(context, node, depth);
      if (!source) return;
      const result = evaluateExport(context.filename, source, kind);
      if (result.checked && !result.allowed) context.report({ node, message: result.message });
    }
    return {
      ExportNamedDeclaration(node) {
        if (node.source) return;
        for (const specifier of node.specifiers) {
          check(
            specifier.local,
            node.exportKind === "type" || specifier.exportKind === "type" ? "type" : "value",
          );
        }
        const declaration = node.declaration;
        if (declaration?.type === "TSTypeAliasDeclaration")
          check(declaration.typeAnnotation, "type");
        if (declaration?.type === "VariableDeclaration") {
          for (const variable of declaration.declarations) {
            const bindings = context.sourceCode.getDeclaredVariables(variable);
            const depths = bindings.flatMap((binding) => binding.identifiers.map(selectionDepth));
            check(variable.init, "value", Math.min(...depths));
          }
        }
      },
      ExportDefaultDeclaration(node) {
        check(node.declaration, "value");
      },
    };
  },
});

const lintDirective = /^\s*(?:oxlint|eslint)-disable(?:-next-line|-line)?(?:\s+(.*))?$/s;
const explainedLint = /^[@a-z].*?\s--\s+\S/s;

// effect-tsgo obeys a directive anywhere in a file, even inside text, and applies every
// "<rule>:<level>" setting that follows it, including settings within the reason. It only
// reports an unused directive when a single rule is suppressed for the next line.
const effectDirective = /@effect-diagnostics(?:-next-line)?\s+[^\n]*/g;
const effectSetting = /[\w*]:(?:off|skip-file|error|warn|warning|message|suggestion)\b/gi;
const explainedEffect = /^\s*@effect-diagnostics-next-line[ \t]+\w+:off[ \t]+--[ \t]+\S/;

function unexplainedSuppressions({ sourceCode }: Context) {
  const comments = sourceCode.getAllComments();
  const lint = comments.flatMap(({ value, loc }) => {
    const directive = lintDirective.exec(value);
    if (!directive || explainedLint.test(directive[1] ?? "")) return [];
    return [{ line: loc.start.line, example: "oxlint-disable-next-line <rule>" }];
  });
  // Match the exact directive in the comment. The range includes the opening // or /*.
  const explained = new Set(
    comments
      .filter(({ value }) => explainedEffect.test(value))
      .map(({ range, value }) => range[0] + 2 + value.indexOf("@")),
  );
  const effect = Array.from(sourceCode.text.matchAll(effectDirective))
    .filter((match) => {
      const levels = match[0].match(effectSetting);
      if (!levels) return false;
      return levels.length > 1 || !explained.has(match.index);
    })
    .map(({ index }) => ({
      line: sourceCode.getLocFromIndex(index).line,
      example: "@effect-diagnostics-next-line <rule>:off",
    }));
  return [...lint, ...effect];
}

// Suppressions cannot hide a report at the very start of the file.
const fileStart = { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } };

const suppressionReason = defineRule({
  create(context) {
    return {
      Program() {
        for (const { line, example } of unexplainedSuppressions(context)) {
          context.report({
            loc: fileStart,
            message: `The suppression on line ${line} needs a rule and a reason why the code should stay as it is. Use "${example} -- <reason>".`,
          });
        }
      },
    };
  },
});

export default definePlugin({
  meta: { name: "friction" },
  rules: { reexports, "suppression-reason": suppressionReason },
});
