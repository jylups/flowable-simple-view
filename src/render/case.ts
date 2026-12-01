import { caseOutline } from '../core/outline.js';
import type { CaseItem } from '../core/outline.js';
import { badges, el, icon, line, mountView } from './common.js';
import type { SimpleView, SimpleViewOptions } from './common.js';

export type CaseViewOptions = SimpleViewOptions;

function tooltip(item: CaseItem): string {
    return [item.name, item.persona && `Who: ${item.persona}`, item.screen, item.detail, ...item.startsWhen.map((start) => `Starts: ${start}`)].filter(Boolean).join('\n');
}

function itemBox(item: CaseItem, options: CaseViewOptions): HTMLDivElement {
    const box = el('div', `fsv-box fsv-item fsv-kind-${item.kind}`);
    const marks = badges(item);

    box.dataset.id = item.id;
    box.title = tooltip(item);
    box.append(el('div', 'fsv-kind', item.kindLabel), el('div', 'fsv-name', item.name));

    if (item.persona) {
        box.appendChild(line(options, 'user', item.persona));
    }

    if (item.screen) {
        box.appendChild(line(options, 'file', item.screen));
    }

    if (item.detail) {
        box.appendChild(line(options, 'info', item.detail, 'fsv-muted'));
    }

    item.startsWhen.forEach((start) => box.appendChild(line(options, 'play', start, 'fsv-starts')));

    if (marks) {
        box.appendChild(marks);
    }

    return box;
}

function stageBox(stage: CaseItem, options: CaseViewOptions, root: boolean): HTMLDivElement {
    const box = el('div', root ? 'fsv-stage fsv-root' : 'fsv-stage');
    const header = el('div', 'fsv-stage-header');
    const marks = badges(stage);

    box.dataset.id = stage.id;
    header.append(el('span', 'fsv-kind', stage.kindLabel), el('strong', 'fsv-stage-name', stage.name));

    if (marks) {
        header.appendChild(marks);
    }

    box.appendChild(header);

    if (!root) {
        box.appendChild(line(options, 'play', stage.startsWhen.join('; or '), 'fsv-starts'));
    }

    if (stage.events?.length) {
        const events = el('div', 'fsv-events');

        events.appendChild(el('span', 'fsv-kind', 'Events'));
        stage.events.forEach((event) => {
            const badge = el('span', 'fsv-badge', `${event.kindLabel}: ${event.name}`);

            badge.title = event.startsWhen.join('; or ');
            events.appendChild(badge);
        });
        box.appendChild(events);
    }

    (stage.rows || []).forEach((items, index) => {
        if (index > 0) {
            const then = el('div', 'fsv-then');

            then.appendChild(icon(options, 'arrow-down'));
            box.appendChild(then);
        }

        const row = el('div', 'fsv-row');

        items.forEach((item) => row.appendChild(item.kind === 'stage' ? stageBox(item, options, false) : itemBox(item, options)));
        box.appendChild(row);
    });

    return box;
}

/**
 * Draws the Simple view of a CMMN case plan into an element: its stages as
 * groups of plain boxes, in each the items in the order their sentries start
 * them, each with what starts it in plain words, who works it and which
 * screen it shows.
 */
export function renderCaseOutline(container: HTMLElement, xml: string, options: CaseViewOptions = {}): SimpleView {
    return mountView(container, 'fsv-case', xml, options, (root, source) => {
        root.appendChild(stageBox(caseOutline(source).plan, options, true));
    });
}
