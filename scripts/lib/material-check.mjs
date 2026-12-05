// Material first (UIX-044, UIX-045; V2-M15b), pure logic over a set of source texts. scripts/check-material.mjs feeds it the sources.
// Templates are parsed with the Angular compiler, so inline templates count like template files.
import { parseTemplate, TmplAstRecursiveVisitor, tmplAstVisitAll } from '@angular/compiler';
import ts from 'typescript';

/** The folder that may style Material internals. */
const THEME_DIR = '/ui/theme/';

/** A native control must carry one of these attributes, which make it a Material component. */
const MATERIAL_ATTRIBUTES = {
  button: ['matButton', 'mat-button', 'matIconButton', 'mat-icon-button', 'matFab', 'mat-fab', 'matMiniFab', 'mat-mini-fab', 'mat-menu-item', 'matMenuItem', 'mat-list-item', 'matListItem'],
  input: ['matInput', 'matSliderThumb', 'matSliderStartThumb', 'matSliderEndThumb'],
  select: ['matNativeControl'],
  textarea: ['matInput', 'matNativeControl'],
};

/** Roles of widgets that Material or the CDK provides: writing one by hand means building the widget by hand. */
const WIDGET_ROLES = new Set([
  'alertdialog', 'button', 'checkbox', 'combobox', 'dialog', 'listbox', 'menu', 'menubar', 'menuitem', 'menuitemcheckbox', 'menuitemradio',
  'option', 'progressbar', 'radio', 'radiogroup', 'slider', 'spinbutton', 'switch', 'tab', 'tablist', 'tabpanel', 'tooltip',
]);

const INTERNAL_STYLE = /\.(?:mat|mdc)-[a-z]|::ng-deep/g;

function templateFindings(template, path) {
  const parsed = parseTemplate(template, path, { preserveWhitespaces: false });
  if (parsed.errors?.length) return parsed.errors.map((error) => `template does not parse: ${error.msg}`);
  const findings = [];
  class Visitor extends TmplAstRecursiveVisitor {
    visitElement(element) {
      const names = new Set([...element.attributes, ...element.inputs].map((attribute) => attribute.name));
      const needed = MATERIAL_ATTRIBUTES[element.name];
      if (needed && !needed.some((name) => names.has(name))) findings.push(`<${element.name}> without a Material directive`);
      const role = element.attributes.find((attribute) => attribute.name === 'role')?.value;
      if (role && WIDGET_ROLES.has(role)) findings.push(`hand-written role="${role}"`);
      if (element.name === 'mat-icon' && element.children.some((child) => typeof child.value !== 'undefined' && String(child.value?.source ?? child.value).trim() !== '')) {
        findings.push('text inside <mat-icon>');
      }
      super.visitElement(element);
    }
  }
  tmplAstVisitAll(new Visitor(), parsed.nodes);
  return findings;
}

function styleFindings(styles) {
  const code = styles.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');
  return [...new Set(code.match(INTERNAL_STYLE) ?? [])].map((match) => `styles Material internals (${match}…) outside ui/theme/`);
}

/** The `template`, `styles` and `host.role` of every component or directive of a TypeScript source. */
function decorated(path, text) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const templates = [];
  const styles = [];
  const roles = [];
  const literals = (node) => (ts.isStringLiteralLike(node) ? [node.text] : ts.isArrayLiteralExpression(node) ? node.elements.flatMap(literals) : []);
  const visit = (node) => {
    const call = ts.isDecorator(node) && ts.isCallExpression(node.expression) ? node.expression : undefined;
    const metadata = call?.arguments[0];
    if (metadata && ts.isObjectLiteralExpression(metadata)) {
      for (const property of metadata.properties.filter(ts.isPropertyAssignment)) {
        const name = property.name.getText(source);
        if (name === 'template') templates.push(...literals(property.initializer));
        if (name === 'styles') styles.push(...literals(property.initializer));
        if (name === 'host' && ts.isObjectLiteralExpression(property.initializer)) {
          for (const entry of property.initializer.properties.filter(ts.isPropertyAssignment)) {
            if (entry.name.getText(source).replace(/['"]/g, '') === 'role') roles.push(...literals(entry.initializer));
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { templates, styles, roles };
}

/** files: { path: text } of templates, styles and TypeScript sources. Returns a Map of path → findings, only files with findings. */
export function findMaterialViolations(files) {
  const result = new Map();
  for (const [path, text] of Object.entries(files)) {
    const findings = [];
    if (path.endsWith('.html')) findings.push(...templateFindings(text, path));
    else if (path.endsWith('.ts')) {
      const { templates, styles, roles } = decorated(path, text);
      findings.push(...templates.flatMap((template) => templateFindings(template, path)));
      findings.push(...roles.filter((role) => WIDGET_ROLES.has(role)).map((role) => `hand-written role="${role}"`));
      if (!path.includes(THEME_DIR)) findings.push(...styles.flatMap(styleFindings));
    } else if (!path.includes(THEME_DIR)) findings.push(...styleFindings(text));
    if (findings.length > 0) result.set(path, findings);
  }
  return result;
}

/**
 * Applies the two lists: `exceptions` (docs/material-exceptions.md) may have findings for good, `pending` (not yet migrated) for
 * now. An entry of either list without a finding is stale. Returns one line per violation.
 */
export function judgeMaterialViolations({ violations, exceptions, pending }) {
  const lines = [];
  for (const [path, findings] of violations) {
    if (!exceptions.has(path) && !pending.has(path)) lines.push(...findings.map((finding) => `${path}: ${finding} (UIX-044)`));
  }
  for (const [list, entries] of [['exception', exceptions], ['pending entry', pending]]) {
    for (const path of entries) {
      if (!violations.has(path)) lines.push(`${path}: stale ${list}, the file has no finding or does not exist`);
    }
  }
  for (const path of pending) {
    if (exceptions.has(path)) lines.push(`${path}: listed both as exception and as pending`);
  }
  return lines;
}
