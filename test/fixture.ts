import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** A model from test/fixtures (made up, for the tests and the demo). */
export function fixture(name: string): string {
    return readFileSync(resolve('test/fixtures', name), 'utf8');
}
