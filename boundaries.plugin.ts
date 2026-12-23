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

function importedSource(context: Context, node: ESTree.Node) {
  const expression = unwrap(node);
  const local = localBinding(expression);
  if (local.type !== "Identifier") return undefined;
  const scope = context.sourceCode.getScope(local);
  const binding = scope.references.find((ref) => ref.identifier === local)?.resolved;
  const definition = binding?.defs[0];
  if (definition?.parent?.type !== "ImportDeclaration") return undefined;
  // Only namespace members name exports. A value like fn.name is ordinary metadata.
  if (local !== expression && definition.node.type !== "ImportNamespaceSpecifier") return undefined;
  return definition.parent.source.value;
}

// Boundaries sees the original import, but a later local export has no module
// specifier. Check the original dependency again as an export.
const reexports = defineRule({
  create(context) {
    function check(node: ESTree.Node | null, kind: "type" | "value") {
      if (!node) return;
      const source = importedSource(context, node);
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
          for (const { init } of declaration.declarations) {
            check(init, "value");
          }
        }
      },
      ExportDefaultDeclaration(node) {
        check(node.declaration, "value");
      },
    };
  },
});

export default definePlugin({ meta: { name: "friction" }, rules: { reexports } });
