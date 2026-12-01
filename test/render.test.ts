import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderCaseOutline, renderProcessOutline } from '../src/index.js';
import { fixture } from './fixture.js';

function text(element: Element | null | undefined): string {
    return (element?.textContent || '').replace(/\s+/g, ' ').trim();
}

let container: HTMLElement;

beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
});

afterEach(() => container.remove());

describe('renderProcessOutline', () => {
    it('draws a process as boxes with who works them and their screen, arrows and named branches', () => {
        renderProcessOutline(container, fixture('purchase-request.bpmn'));

        const review = container.querySelector('.fsv-box[data-id="reviewRequest"]');
        expect(container.firstElementChild!.className).toBe('fsv fsv-process');
        expect(text(review?.querySelector('.fsv-kind'))).toBe('Task');
        expect(text(review?.querySelector('.fsv-name'))).toBe('Review [itemName] request');
        expect(text(review)).toContain('Approver');
        expect(text(review)).toContain('Page /purchases/review');
        expect(review?.getAttribute('title')).toBe('Review [itemName] request\nWho: Approver\nAssignment: APPROVER or FINANCE · Approver\nPage /purchases/review');
        expect(review?.classList).toContain('fsv-kind-userTask');

        expect(container.querySelectorAll('.fsv-box').length).toBe(8);
        expect(container.querySelectorAll('.fsv-arrow').length).toBe(17);
        expect(Array.from(container.querySelectorAll('.fsv-edge-label')).map(text)).toEqual(
            expect.arrayContaining(['Rejected', 'Otherwise', 'reviewOutcome is APPROVED', 'timer, meanwhile', 'timer'])
        );
        expect(container.querySelectorAll('.fsv-arrow.fsv-back').length).toBe(1);
        expect(text(container.querySelector('.fsv-box[data-id="receiveGoods"] .fsv-muted'))).toBe('Runs process goodsReceipt · In Ordering');
    });

    it('draws events and gateways as marks with their names', () => {
        renderProcessOutline(container, fixture('purchase-request.bpmn'));

        const gateway = container.querySelector('.fsv-mark[data-id="decision"]');
        expect(gateway?.classList).toContain('fsv-gateway');
        expect(text(gateway)).toBe('Approved?');
        expect(container.querySelector('.fsv-mark[data-id="done"]')?.classList).toContain('fsv-end');
        expect(container.querySelector('.fsv-mark[data-id="start"]')?.classList).not.toContain('fsv-end');
    });

    it('titles the event subprocess and the pools of a collaboration', () => {
        renderProcessOutline(container, fixture('purchase-request.bpmn'));
        expect(Array.from(container.querySelectorAll('.fsv-section-title')).map(text)).toEqual(['Cancel request (starts on: Cancellation received)']);

        renderProcessOutline(container, fixture('supplier-collaboration.bpmn'));
        expect(Array.from(container.querySelectorAll('.fsv-section-title')).map(text)).toEqual(['Buyer', 'Supplier']);
        expect(container.querySelectorAll('.fsv').length).toBe(1);
    });

    it('keeps the boxes apart', () => {
        renderProcessOutline(container, fixture('purchase-request.bpmn'));

        const boxes = Array.from<HTMLElement>(container.querySelectorAll('.fsv-section:first-child .fsv-node')).map((box) => ({
            left: parseFloat(box.style.left),
            top: parseFloat(box.style.top),
            right: parseFloat(box.style.left) + parseFloat(box.style.width),
            bottom: parseFloat(box.style.top) + parseFloat(box.style.height)
        }));
        const overlapping = boxes.filter((a, i) => boxes.some((b, j) => i !== j && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top));

        expect(boxes.length).toBe(15);
        expect(overlapping.length).toBe(0);
    });

    it('sizes the canvas and the arrows to the layout, and takes the box size and column gap from the options', () => {
        renderProcessOutline(container, fixture('supplier-collaboration.bpmn'));
        const canvas = container.querySelector<HTMLElement>('.fsv-canvas')!;
        const width = parseFloat(canvas.style.width);

        expect(container.querySelector('.fsv-arrows')!.getAttribute('width')).toBe(String(width));

        renderProcessOutline(container, fixture('supplier-collaboration.bpmn'), { boxSize: { width: 300, height: 80 }, columnGap: 40 });
        const box = container.querySelector<HTMLElement>('.fsv-box')!;

        expect(box.style.width).toBe('300px');
        expect(box.style.height).toBe('80px');
        expect(parseFloat(container.querySelector<HTMLElement>('.fsv-canvas')!.style.width)).not.toBe(width);
    });

    it('gives each view its own arrowhead', () => {
        const other = document.createElement('div');

        document.body.appendChild(other);
        renderProcessOutline(container, fixture('supplier-collaboration.bpmn'));
        renderProcessOutline(other, fixture('supplier-collaboration.bpmn'));

        const id = (element: HTMLElement) => element.querySelector('marker')!.id;
        expect(id(container)).not.toBe(id(other));
        expect(container.querySelector('.fsv-arrow')!.getAttribute('marker-end')).toBe(`url(#${id(container)})`);
        other.remove();
    });

    it('shows an error box for a model that is not a process, and calls onError without throwing', () => {
        const onError = vi.fn();

        expect(() => renderProcessOutline(container, fixture('insurance-claim.cmmn'), { onError })).not.toThrow();
        expect(text(container.querySelector('.fsv-error'))).toBe('Failed to show the simple view: The model has no BPMN process');
        expect(container.querySelector('.fsv-error')!.getAttribute('role')).toBe('alert');
        expect(onError).toHaveBeenCalledWith('Failed to show the simple view: The model has no BPMN process');
    });

    it('leaves the error to the app when showError is false', () => {
        const onError = vi.fn();

        renderProcessOutline(container, fixture('malformed.bpmn'), { onError, showError: false });

        expect(container.querySelector('.fsv-error')).toBeNull();
        expect(onError).toHaveBeenCalledWith('Failed to show the simple view: The model is not well-formed XML');
    });

    it('draws again on update, recovers from an error, and empties on destroy', () => {
        const view = renderProcessOutline(container, fixture('malformed.bpmn'));
        expect(container.querySelector('.fsv-error')).not.toBeNull();

        view.update(fixture('supplier-collaboration.bpmn'));
        expect(container.querySelector('.fsv-error')).toBeNull();
        expect(container.querySelectorAll('.fsv-box').length).toBe(5);

        view.update('  ');
        expect(container.querySelector('.fsv')!.childElementCount).toBe(0);

        view.destroy();
        expect(container.childElementCount).toBe(0);
    });

    it('draws its own icons, or the app\'s', () => {
        renderProcessOutline(container, fixture('purchase-request.bpmn'));
        expect(container.querySelector('.fsv-box[data-id="reviewRequest"] .fsv-line svg.fsv-icon.fsv-icon-user')).not.toBeNull();

        renderProcessOutline(container, fixture('purchase-request.bpmn'), {
            icon: (name) => {
                const glyph = document.createElement('i');

                glyph.className = `pi pi-${name}`;
                return glyph;
            }
        });
        expect(container.querySelector('.fsv-box[data-id="reviewRequest"] .fsv-line i')!.className).toBe('pi pi-user fsv-icon fsv-icon-user');
        expect(container.querySelector('svg.fsv-icon')).toBeNull();
    });
});

describe('renderCaseOutline', () => {
    it('draws a case plan as stages of boxes with what starts each item', () => {
        renderCaseOutline(container, fixture('insurance-claim.cmmn'));

        expect(container.firstElementChild!.className).toBe('fsv fsv-case');
        expect(text(container.querySelector('.fsv-stage.fsv-root .fsv-stage-name'))).toBe('Insurance Claim');
        expect(Array.from(container.querySelectorAll('.fsv-stage-name')).map(text)).toEqual(['Insurance Claim', 'Assessment', 'Settlement']);
        expect(container.querySelector('.fsv-root > .fsv-starts')).toBeNull();
        expect(text(container.querySelector('.fsv-stage[data-id="piAssessment"] > .fsv-starts'))).toBe('After Claim registered is reached');

        const assess = container.querySelector('.fsv-item[data-id="piAssessDamage"]')!;
        expect(text(assess)).toContain('Assess damage for [policyNumber]');
        expect(text(assess)).toContain('Adjuster');
        expect(text(assess)).toContain('Page /claims/assess');
        expect(text(assess)).toContain('When its stage starts');
        expect(Array.from(assess.querySelectorAll('.fsv-badge')).map(text)).toEqual(['Started by a user', 'Can repeat']);
        expect(assess.getAttribute('title')).toBe('Assess damage for [policyNumber]\nWho: Adjuster\nPage /claims/assess\nStarts: When its stage starts');

        expect(Array.from(container.querySelectorAll('.fsv-item[data-id="piCoverage"] .fsv-badge')).map(text)).toEqual(['Required']);
        expect(container.querySelector('.fsv-item[data-id="piRegistered"]')!.classList).toContain('fsv-kind-milestone');
    });

    it('lists the events of a stage and puts a down arrow between its rows', () => {
        renderCaseOutline(container, fixture('insurance-claim.cmmn'));

        expect(Array.from(container.querySelectorAll('.fsv-events .fsv-badge')).map(text)).toEqual(['User action: Claim withdrawn', 'Timer: Assessment deadline']);
        expect(container.querySelector('.fsv-events .fsv-badge')!.getAttribute('title')).toBe('When it happens');
        // the case plan has four rows, Assessment and Settlement two each
        expect(container.querySelectorAll('.fsv-then').length).toBe(5);
        expect(container.querySelector('.fsv-then .fsv-icon-arrow-down')).not.toBeNull();
    });

    it('shows an error box for a model that is not a case plan', () => {
        const onError = vi.fn();

        renderCaseOutline(container, fixture('purchase-request.bpmn'), { onError });

        expect(text(container.querySelector('.fsv-error'))).toBe('Failed to show the simple view: The model has no CMMN case plan');
        expect(onError).toHaveBeenCalledTimes(1);
    });
});
