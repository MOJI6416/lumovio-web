#!/usr/bin/env node
/**
 * Which messages the browser needs, per part of the site. A page's HTML carries the messages its client components can
 * read (NextIntlClientProvider); the whole catalogue is ~150 thousand characters, a page's components read a fraction of
 * it. This script reads the source, follows the imports of every route file into the client code, collects the keys
 * that code can ask for, and writes them per scope to src/i18n/client-messages.gen.ts:
 *
 * - `root`: what the root layout's provider gives every page — the client code of the root layout, its error and
 *   not-found pages, the shared layouts above the scopes, and any route file no scope covers (a new page still works).
 * - one entry per `<ClientMessages scope="…">` in a route file: in a layout, for every route file under its folder; in
 *   a page, for that page. Only what `root` doesn't already give.
 *
 * Keys a component can ask for: `useTranslations("ns")` bound to a name and called with a literal key (through `?:`
 * and `??` between literals; a template's fixed start reads every key that starts so), and every "ns.key" literal in
 * the client code (tables of keys handed to a translator). A translator called with a computed key, or handed on as a
 * value, gives its whole namespace; a root translator (`useTranslations()`) with a computed key reads the literals
 * above, and a cast `key as "ns.x"` gives the whole "ns". A route file with its own NextIntlClientProvider (the design
 * system's showcase) is left out.
 *
 *   node scripts/client-messages.mjs           rewrite the generated file
 *   node scripts/client-messages.mjs --check   exit 1 if it is out of date (the test does the same)
 *   node scripts/client-messages.mjs --sizes   characters per scope in each language
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import ts from "typescript";

const WEB = resolve(import.meta.dirname, "..");
const SRC = join(WEB, "src");
const APP = join(SRC, "app");
const LOCALE_DIR = join(APP, "[locale]");
const OUT = join(SRC, "i18n", "client-messages.gen.ts");
const en = JSON.parse(readFileSync(join(WEB, "messages", "en.json"), "utf8"));
const NAMESPACES = new Set(Object.keys(en));
const HOOK_DEPS = /^use(Effect|LayoutEffect|InsertionEffect|Memo|Callback|ImperativeHandle)$/;
/**
 * Modules that hand their root translator to a component of the same module, read here: it is called with keys
 * written as literals (or casts) in that module or the ones it imports.
 */
const HANDED_ON = new Map([["src/components/tvui/screens/SearchScreen.tsx", "TvPerson: person.dept* from departmentKey"]]);
const ROUTE_FILE = /^(page|layout|template|error|not-found|loading|default)\.tsx$/;

const posix = (p) => p.split(sep).join("/");

function sourceFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts")) out.push(p);
  }
  return out;
}

function resolveImport(from, spec) {
  let base;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  // Source modules only (a JSON catalogue, a stylesheet or a module outside src has no client keys to read).
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (/\.tsx?$/.test(c) && c.startsWith(SRC + sep) && existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** A message path exists in the English catalogue: a namespace, a subtree or a message. */
function known(path) {
  let node = en;
  for (const part of path.split(".")) {
    if (!node || typeof node !== "object" || !Object.hasOwn(node, part)) return false;
    node = node[part];
  }
  return true;
}

/** "ns.sub.pre*": the keys of ns.sub that start with "pre" (a template's fixed start); "ns.sub." reads ns.sub. */
function prefixPath(text) {
  if (text.endsWith(".")) return known(text.slice(0, -1)) ? text.slice(0, -1) : null;
  const at = text.lastIndexOf(".");
  if (at < 0) return NAMESPACES.has(text) ? `${text}*` : null;
  return known(text.slice(0, at)) ? `${text}*` : null;
}

const files = sourceFiles(SRC);
const program = ts.createProgram(files, {
  noResolve: true,
  noLib: true,
  jsx: ts.JsxEmit.Preserve,
  allowJs: false,
  types: [],
});
const checker = program.getTypeChecker();

/** Parsed facts of a module. */
const modules = new Map();

function analyze(file) {
  if (modules.has(file)) return modules.get(file);
  const sf = program.getSourceFile(posix(file));
  const first = sf.statements[0];
  const client = Boolean(first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) && first.expression.text === "use client");
  const deps = new Set();
  const paths = new Set();
  const problems = [];
  const where = (node) => `${posix(relative(WEB, file))}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;
  const add = (path) => {
    if (path) paths.add(path);
  };
  const useTranslationsNames = new Set();
  let scope = null;
  let ownProvider = false;

  const keysOf = (expr) => {
    if (!expr) return null;
    if (ts.isParenthesizedExpression(expr)) return keysOf(expr.expression);
    if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return [expr.text];
    if (ts.isTemplateExpression(expr)) return [`${expr.head.text}*`];
    if (ts.isConditionalExpression(expr)) {
      const a = keysOf(expr.whenTrue);
      const b = keysOf(expr.whenFalse);
      return a && b ? [...a, ...b] : null;
    }
    if (ts.isBinaryExpression(expr) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(expr.operatorToken.kind)) {
      const a = keysOf(expr.left);
      const b = keysOf(expr.right);
      return a && b ? [...a, ...b] : null;
    }
    return null;
  };
  /** A key relative to a translator's namespace, as a path ("*" at the end: every key starting so). */
  const keyPath = (prefix, key) => {
    const full = prefix ? `${prefix}.${key}` : key;
    if (full.endsWith("*")) return prefixPath(full.slice(0, -1));
    return known(full) ? full : null;
  };
  /** Namespaces named by casts in an expression (`k as "common.minutes"`). */
  const castNamespaces = (expr) => {
    const out = [];
    const visit = (n) => {
      if (ts.isAsExpression(n) && ts.isLiteralTypeNode(n.type) && ts.isStringLiteral(n.type.literal)) {
        const ns = n.type.literal.text.split(".")[0];
        if (NAMESPACES.has(ns)) out.push(ns);
      }
      ts.forEachChild(n, visit);
    };
    visit(expr);
    return out;
  };

  const bindings = [];
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const spec = node.moduleSpecifier.text;
      if (spec === "next-intl" && clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const el of clause.namedBindings.elements) {
          if ((el.propertyName ?? el.name).text === "useTranslations") useTranslationsNames.add(el.name.text);
        }
      }
      const typeOnly =
        clause?.isTypeOnly ||
        (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings) && clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every((e) => e.isTypeOnly));
      if (!typeOnly) {
        const r = resolveImport(file, spec);
        if (r) deps.add(r);
      }
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && !node.isTypeOnly) {
      const r = resolveImport(file, node.moduleSpecifier.text);
      if (r) deps.add(r);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const arg = node.arguments[0];
      if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) {
        const r = resolveImport(file, arg.text);
        if (r) deps.add(r);
      }
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && useTranslationsNames.has(node.expression.text)) {
      const arg = node.arguments[0];
      const ns = arg ? keysOf(arg) : [""];
      const prefix = ns && ns.length === 1 && !ns[0].endsWith("*") ? ns[0] : null;
      if (prefix === null) problems.push(`${where(node)}: useTranslations with a computed namespace`);
      else if (prefix && !known(prefix)) problems.push(`${where(node)}: no namespace "${prefix}" in messages/en.json`);
      else {
        const decl = node.parent;
        if (ts.isVariableDeclaration(decl) && decl.initializer === node && ts.isIdentifier(decl.name)) bindings.push({ id: decl.name, prefix });
        else if (prefix) add(prefix);
        else problems.push(`${where(node)}: useTranslations() not bound to a name`);
      }
    } else if (ts.isJsxAttribute(node) && node.name.getText(sf) === "scope" && node.initializer && ts.isStringLiteral(node.initializer)) {
      const tag = node.parent.parent;
      if ((ts.isJsxOpeningElement(tag) || ts.isJsxSelfClosingElement(tag)) && tag.tagName.getText(sf) === "ClientMessages") scope = node.initializer.text;
    } else if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(sf) === "NextIntlClientProvider") {
      ownProvider = true;
    }
    // Keys written as literals: "ns.key", or a template's fixed start ("ns.key${…}").
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const t = node.text;
      if (/^[A-Za-z]+(\.[A-Za-z0-9_]+)+$/.test(t) && NAMESPACES.has(t.split(".")[0]) && known(t)) add(t);
    } else if (ts.isTemplateExpression(node)) {
      const t = node.head.text;
      if (/^[A-Za-z]+\.[A-Za-z0-9_.]*$/.test(t) && NAMESPACES.has(t.split(".")[0])) add(prefixPath(t));
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  // Every use of each translator.
  for (const { id, prefix } of bindings) {
    const symbol = checker.getSymbolAtLocation(id);
    const refs = [];
    const find = (n) => {
      if (ts.isIdentifier(n) && n !== id && n.text === id.text && checker.getSymbolAtLocation(n) === symbol) refs.push(n);
      ts.forEachChild(n, find);
    };
    find(sf);
    for (const ref of refs) {
      const parent = ref.parent;
      let call = null;
      if (ts.isCallExpression(parent) && parent.expression === ref) call = parent;
      else if (
        ts.isPropertyAccessExpression(parent) &&
        parent.expression === ref &&
        ["rich", "markup", "raw", "has"].includes(parent.name.text) &&
        ts.isCallExpression(parent.parent) &&
        parent.parent.expression === parent
      )
        call = parent.parent;
      if (call) {
        const arg = call.arguments[0];
        const keys = keysOf(arg);
        if (keys) {
          for (const k of keys) {
            const p = keyPath(prefix, k);
            if (p) add(p);
            else if (prefix) add(prefix);
            else problems.push(`${where(call)}: no message "${k}" in messages/en.json`);
          }
        } else if (prefix) add(prefix);
        else for (const ns of castNamespaces(arg)) add(ns);
        continue;
      }
      // A hook's dependency list reads nothing.
      if (ts.isArrayLiteralExpression(parent) && ts.isCallExpression(parent.parent) && parent.parent.arguments[1] === parent) {
        const callee = parent.parent.expression;
        const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
        if (HOOK_DEPS.test(name)) continue;
      }
      // Handed on as a value: whatever is done with it.
      if (prefix) add(prefix);
      else if (HANDED_ON.has(posix(relative(WEB, file)))) for (const ns of castNamespaces(sf)) add(ns);
      else problems.push(`${where(ref)}: the root translator handed on — bind a namespace, or call it here`);
    }
  }
  const facts = { client, deps, paths, problems, scope, ownProvider };
  modules.set(file, facts);
  return facts;
}

/** Message paths the client code reachable from these files can read, and the problems met there. */
function closure(entries) {
  const seen = new Set();
  const paths = new Set();
  const problems = new Set();
  const stack = entries.map((f) => [f, false]);
  while (stack.length) {
    const [f, inClient] = stack.pop();
    const key = `${f}|${inClient}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const m = analyze(f);
    const client = inClient || m.client;
    if (client) {
      for (const p of m.paths) paths.add(p);
      for (const p of m.problems) problems.add(p);
    }
    for (const d of m.deps) stack.push([d, client]);
  }
  return { paths, problems };
}

/** A path as a node ("a.b") and, for "a.b.pre*", the start its keys share. */
function parts(path) {
  if (!path.endsWith("*")) return { node: path, start: null };
  const at = path.lastIndexOf(".");
  return { node: at < 0 ? "" : path.slice(0, at), start: path.slice(at + 1, -1) };
}

/** Whether path `q` gives everything `p` names. */
function covers(q, p) {
  const Q = parts(q);
  const P = parts(p);
  if (Q.start === null) return P.node === Q.node || P.node.startsWith(`${Q.node}.`);
  if (P.node === Q.node) return P.start?.startsWith(Q.start) ?? false;
  if (Q.node && !P.node.startsWith(`${Q.node}.`)) return false;
  const rest = Q.node ? P.node.slice(Q.node.length + 1) : P.node;
  return rest.split(".")[0].startsWith(Q.start);
}

/** Whether `set` already gives `path`. */
function covered(set, path) {
  for (const q of set) if (covers(q, path)) return true;
  return false;
}

/** The smallest list of paths giving the same messages: no path inside another one of the list. */
function minimal(set) {
  const all = [...new Set(set)];
  return all.filter((p) => !all.some((q) => q !== p && covers(q, p) && !(covers(p, q) && q > p))).sort();
}

export function generate() {
  const routeFiles = files.filter((f) => f.startsWith(LOCALE_DIR + sep) && ROUTE_FILE.test(f.slice(f.lastIndexOf(sep) + 1)));
  const scopes = new Map(); // name → { dir | file }
  const selfProvided = [];
  for (const f of routeFiles) {
    const m = analyze(f);
    if (m.ownProvider && f !== join(LOCALE_DIR, "layout.tsx")) selfProvided.push(f);
    if (!m.scope) continue;
    if (scopes.has(m.scope)) throw new Error(`scope "${m.scope}" declared twice: ${posix(relative(WEB, f))}`);
    const isLayout = f.endsWith(`${sep}layout.tsx`);
    scopes.set(m.scope, { file: f, dir: isLayout ? dirname(f) : null });
  }
  const inDir = (f, dir) => f.startsWith(dir + sep);
  const owner = (f) => {
    if (selfProvided.some((s) => inDir(f, dirname(s)) || f === s)) return null;
    let best = null;
    for (const [name, s] of scopes) {
      const hit = s.dir ? inDir(f, s.dir) || f === s.file : f === s.file;
      if (hit && (!best || (s.dir ?? s.file).length > (scopes.get(best).dir ?? scopes.get(best).file).length)) best = name;
    }
    return best;
  };
  const rootFiles = routeFiles.filter((f) => owner(f) === null && !selfProvided.some((s) => inDir(f, dirname(s)) || f === s));
  const root = closure(rootFiles);
  const out = { root: minimal(root.paths) };
  const problems = new Set(root.problems);
  for (const name of [...scopes.keys()].sort()) {
    const own = closure(routeFiles.filter((f) => owner(f) === name));
    for (const p of own.problems) problems.add(p);
    out[name] = minimal(new Set([...own.paths].filter((p) => !covered(root.paths, p))));
  }
  if (problems.size) throw new Error(`client messages: keys that can't be told apart:\n  ${[...problems].sort().join("\n  ")}`);
  const body = Object.entries(out)
    .map(([k, v]) => `  ${JSON.stringify(k)}: [\n${v.map((p) => `    ${JSON.stringify(p)},`).join("\n")}\n  ],`)
    .join("\n");
  return {
    scopes: out,
    rootFiles: rootFiles.map((f) => posix(relative(APP, f))),
    text: `// Generated by scripts/client-messages.mjs from the source: run it after changing which messages client code reads.
// The messages each part of the site gives its client components (see the script).

export const CLIENT_MESSAGES = {
${body}
} as const satisfies Record<string, readonly string[]>;

export type ClientMessagesScope = Exclude<keyof typeof CLIENT_MESSAGES, "root">;
`,
  };
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const g = generate();
  if (process.argv.includes("--check")) {
    const now = existsSync(OUT) ? readFileSync(OUT, "utf8").replace(/\r\n/g, "\n") : "";
    if (now !== g.text) {
      console.error("src/i18n/client-messages.gen.ts is out of date: node scripts/client-messages.mjs");
      process.exit(1);
    }
  } else if (process.argv.includes("--sizes")) {
    const { pickMessages } = await import("../src/i18n/pick-messages.ts");
    for (const locale of ["en", "ru"]) {
      const all = JSON.parse(readFileSync(join(WEB, "messages", `${locale}.json`), "utf8"));
      const size = (o) => JSON.stringify(o).length;
      console.log(`${locale}: all ${size(all)}`);
      for (const [k, v] of Object.entries(g.scopes)) console.log(`  ${k.padEnd(14)} ${String(size(pickMessages(all, v))).padStart(7)}`);
    }
    console.log(`route files in root: ${g.rootFiles.join(", ")}`);
  } else {
    writeFileSync(OUT, g.text);
    console.log(`wrote ${posix(relative(WEB, OUT))}: ${Object.keys(g.scopes).length} scopes`);
  }
}
