import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

/** ./dist/bpmn.js → src/bpmn.ts, ./dist/simple-view.css → src/simple-view.css */
function sourceOf(target: string): string {
    return target.replace(/^\.\/dist\//, 'src/').replace(/\.js$/, '.ts');
}

describe('entry points', () => {
    const entries = Object.entries(pkg.exports as Record<string, string | { default: string }>).filter(([path]) => path !== './package.json');

    it.each(entries)('%s has a source file', (_, target) => {
        expect(existsSync(sourceOf(typeof target === 'string' ? target : target.default))).toBe(true);
    });

    it.each(['index', 'bpmn', 'cmmn', 'core'])('src/%s.ts loads', async (name) => {
        await expect(import(`../src/${name}.ts`)).resolves.toBeTypeOf('object');
    });
});
