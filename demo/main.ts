import { renderCaseOutline, renderProcessOutline } from '../src/index.js';
import type { SimpleView } from '../src/index.js';

const view = document.getElementById('view')!;
const model = document.getElementById('model') as HTMLSelectElement;
const theme = document.getElementById('theme') as HTMLSelectElement;
const custom = document.getElementById('custom') as HTMLInputElement;
let current: SimpleView | undefined;

async function show(): Promise<void> {
    const xml = await (await fetch(`../test/fixtures/${model.value}`)).text();

    current?.destroy();
    current = model.value.endsWith('.cmmn') ? renderCaseOutline(view, xml) : renderProcessOutline(view, xml, { onError: (message) => console.warn(message) });
}

model.addEventListener('change', show);
theme.addEventListener('change', () => {
    if (theme.value) {
        document.body.dataset.fsvTheme = theme.value;
    } else {
        delete document.body.dataset.fsvTheme;
    }
});
custom.addEventListener('change', () => view.classList.toggle('custom-colours', custom.checked));

void show();
