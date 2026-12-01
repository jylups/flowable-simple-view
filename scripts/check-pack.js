/**
 * Checks what `npm pack` would publish: only the built files, the README, the
 * LICENSE and the CHANGELOG, and every file the exports map names.
 * Run after `npm run build`.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ALLOWED = [/^dist\//, /^package\.json$/, /^README\.md$/, /^LICENSE$/, /^CHANGELOG\.md$/];
const REQUIRED = ['README.md', 'LICENSE', 'CHANGELOG.md'];

const [pack] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' }));
const files = new Set(pack.files.map((file) => file.path));
const problems = [];

files.forEach((file) => {
  if (!ALLOWED.some((pattern) => pattern.test(file))) {
    problems.push(`should not be published: ${file}`);
  }
});

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const targets = Object.values(pkg.exports).flatMap((target) => (typeof target === 'string' ? [target] : Object.values(target)));

[...REQUIRED, ...targets.map((target) => target.replace(/^\.\//, ''))].forEach((file) => {
  if (!files.has(file)) {
    problems.push(`missing from the package: ${file}`);
  }
});

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

console.log(`${pack.name}@${pack.version}: ${files.size} files, ${pack.size} bytes packed`);
console.log([...files].sort().join('\n'));
