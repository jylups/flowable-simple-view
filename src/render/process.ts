import { processOutline } from '../core/outline.js';
import type { FlowNode } from '../core/outline.js';
import { layoutFlow } from '../core/layout.js';
import { el, line, mountView, place, svgEl } from './common.js';
import type { SimpleView, SimpleViewOptions } from './common.js';

export interface ProcessViewOptions extends SimpleViewOptions {
    /** The size of a task box (default 210 × 118). */
    boxSize?: { width: number; height: number };
    /** The room between columns, for the branch names on the arrows (default 140). */
    columnGap?: number;
}

const TASK = { width: 210, height: 118 };
const GATEWAY = { width: 40, height: 40 };
const EVENT = { width: 32, height: 32 };
const COLUMN_GAP = 140;

let viewCount = 0;

function tooltip(node: FlowNode): string {
    return [node.name, node.persona && `Who: ${node.persona}`, node.personaDetail && `Assignment: ${node.personaDetail}`, node.screen, node.detail].filter(Boolean).join('\n');
}

function taskBox(node: FlowNode, options: ProcessViewOptions): HTMLDivElement {
    const box = el('div', `fsv-box fsv-node fsv-kind-${node.kind}`);

    box.append(el('div', 'fsv-kind', node.kindLabel), el('div', 'fsv-name', node.name));

    if (node.persona) {
        box.appendChild(line(options, 'user', node.persona));
    }

    if (node.screen) {
        box.appendChild(line(options, 'file', node.screen));
    }

    if (node.detail) {
        box.appendChild(line(options, 'info', node.detail, 'fsv-muted'));
    }

    return box;
}

function mark(node: FlowNode): HTMLDivElement {
    const box = el('div', 'fsv-mark fsv-node');

    box.classList.toggle('fsv-gateway', node.shape === 'gateway');
    box.classList.toggle('fsv-end', node.kind === 'endEvent');
    box.appendChild(el('span', 'fsv-mark-label', node.name || node.kindLabel));

    return box;
}

/**
 * Draws the Simple view of a BPMN process into an element: its steps as
 * plain boxes with arrows, left to right, each with who works it and which
 * screen it shows, and the branches named on the arrows. Event subprocesses
 * and the pools of a collaboration follow as flows of their own.
 */
export function renderProcessOutline(container: HTMLElement, xml: string, options: ProcessViewOptions = {}): SimpleView {
    const markerId = `fsv-arrow-${++viewCount}-${Math.random().toString(36).slice(2, 8)}`;
    const task = options.boxSize || TASK;

    return mountView(container, 'fsv-process', xml, options, (root, source) => {
        processOutline(source).sections.forEach((section) => {
            const layout = layoutFlow(
                section.nodes.map((node) => ({ id: node.id, ...(node.shape === 'task' ? task : node.shape === 'gateway' ? GATEWAY : EVENT) })),
                section.edges,
                { columnGap: options.columnGap ?? COLUMN_GAP }
            );
            const view = el('section', 'fsv-section');
            const canvas = el('div', 'fsv-canvas');
            const arrows = svgEl('svg', { class: 'fsv-arrows', width: layout.width, height: layout.height, 'aria-hidden': 'true' });
            const marker = svgEl('marker', { id: markerId, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });

            if (section.title) {
                const title = el('div', 'fsv-section-title', section.title);

                title.setAttribute('role', 'heading');
                title.setAttribute('aria-level', '3');
                view.appendChild(title);
            }

            canvas.style.width = `${layout.width}px`;
            canvas.style.height = `${layout.height}px`;
            marker.appendChild(svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'fsv-arrowhead' }));
            arrows.appendChild(svgEl('defs')).appendChild(marker);
            layout.edges.forEach((edge) => {
                arrows.appendChild(svgEl('path', { d: edge.path, class: edge.back ? 'fsv-arrow fsv-back' : 'fsv-arrow', 'marker-end': `url(#${markerId})` }));
            });
            canvas.appendChild(arrows);

            section.nodes.forEach((node) => {
                const placed = layout.nodes.get(node.id);

                if (!placed) {
                    return;
                }

                const box = node.shape === 'task' ? taskBox(node, options) : mark(node);

                place(box, placed);
                box.dataset.id = node.id;
                box.title = tooltip(node);
                canvas.appendChild(box);
            });

            const placedEdges = new Map(layout.edges.map((edge) => [edge.id, edge]));

            section.edges.forEach((edge) => {
                const placed = placedEdges.get(edge.id);

                if (edge.label && placed) {
                    const label = el('span', 'fsv-edge-label', edge.label);

                    place(label, { x: placed.labelX, y: placed.labelY });
                    canvas.appendChild(label);
                }
            });

            view.appendChild(canvas);
            root.appendChild(view);
        });
    });
}
