// Collect keys at their call sites: comparing dictionaries cannot catch keys absent in both.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const locales = ['en-US', 'zh-CN'];
const targets = [
  'app/cart',
  'app/(shop)/checkout',
  'app/categories',
  'components/products',
  'components/cart',
  'components/layout',
  'components/home',
  'components/auth/auth-modal-shadcn.tsx',
  'components/ui/pagination-controls.tsx',
  'components/ui/sheet.tsx',
  'components/ui/language-switcher.tsx',
];
function files(root) {
  if (fs.statSync(root).isDirectory())
    return fs.readdirSync(root).flatMap(name => files(path.join(root, name)));
  return root.endsWith('.tsx') && !root.includes('.test.') ? [root] : [];
}
function collect(file) {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const namespaces = new Map();
  const calls = [];
  const keys = [];
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const declaration = node.initializer.getText(source);
      const hook = declaration.match(
        /^use(?:Static)?Translations\(['"]([\w-]+)['"]/,
      );
      if (hook && ts.isObjectBindingPattern(node.name)) {
        for (const binding of node.name.elements) {
          if ((binding.propertyName ?? binding.name).getText(source) === 't')
            namespaces.set(binding.name.getText(source), hook[1]);
        }
      }
      const direct = declaration.match(
        /createTranslator\((?:dictionaries|translations)(?:\.(\w+))?\)/,
      );
      if (direct)
        namespaces.set(node.name.getText(source), direct[1] ?? 'product');
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression))
      calls.push(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
  // Header and footer helpers can appear before the hook binding.
  for (const node of calls) {
    if (namespaces.has(node.expression.text)) {
      function record(arg) {
        if (ts.isConditionalExpression(arg)) {
          record(arg.whenTrue);
          record(arg.whenFalse);
          return;
        }
        if (!ts.isStringLiteralLike(arg))
          throw Error(
            `${file}: supply explicit status keys for ${arg.getText(source)}`,
          );
        keys.push([namespaces.get(node.expression.text), arg.text]);
      }
      record(node.arguments[0]);
    }
  }
  return keys;
}
const keys = targets
  .flatMap(name => files(path.join('src', name)))
  .flatMap(collect);
const missing = new Set();
for (const locale of locales) {
  const dictionaries = {};
  for (const [namespace, key] of keys) {
    const dictionary = (dictionaries[namespace] ??= JSON.parse(
      fs.readFileSync(`public/locales/${locale}/${namespace}.json`, 'utf8'),
    ));
    if (process.argv.includes('--simulate-missing')) {
      delete dictionary.resetFilters;
      if (namespace === 'navigation') delete dictionary.products;
    }
    const value = key
      .split('.')
      .reduce((obj, segment) => obj?.[segment], dictionary);
    if (typeof value !== 'string' || !value.trim())
      missing.add(`${locale}/${namespace}:${key}`);
  }
}
console.log(
  `Checked ${keys.length} shopping calls across ${locales.length} locales`,
);
if (missing.size || !keys.length) {
  console.error([...missing].join('\n'));
  process.exitCode = 1;
}

// Pin individual legacy conditionals, not entire files or line ranges. Editing
// or copying an exempt branch requires moving that text to a dictionary.
const { createHash } = require('node:crypto');
function branches(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found = [];
  function visit(node) {
    if (ts.isConditionalExpression(node) || ts.isIfStatement(node)) {
      const test = (node.condition ?? node.expression).getText(source);
      if (
        /\b(?:zh|isZh|isChinese|isEnglish|isEn)\b|['"](?:zh-CN|en-US)['"]/i.test(
          test,
        )
      ) {
        const id = createHash('sha256')
          .update(node.getText(source).replace(/\s+/g, ' '))
          .digest('hex')
          .slice(0, 16);
        const line =
          source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        found.push({ id, line });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return found;
}
const legacy = require('./storefront-legacy-branches.json');
for (const file of ['src/app', 'src/components'].flatMap(files)) {
  if (/^src\/(?:app|components)\/(admin|api)\//.test(file)) continue;
  const allowed = [...(legacy[file] ?? [])];
  const sample =
    process.argv.includes('--simulate-hardcoded') &&
    file === 'src/app/layout.tsx'
      ? `\nconst bad = locale === 'zh-CN' ? '新商品' : 'New item';`
      : '';
  for (const { id, line } of branches(
    file,
    fs.readFileSync(file, 'utf8') + sample,
  )) {
    const index = allowed.indexOf(id);
    if (index !== -1) allowed.splice(index, 1);
    else {
      console.error(`${file}:${line}: hardcoded locale branch ${id}`);
      process.exitCode = 1;
    }
  }
}
