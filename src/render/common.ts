/** What both DOM views share: options, icons, element helpers and error handling. */

/** The icons the views draw. */
export type IconName = 'user' | 'file' | 'info' | 'play' | 'arrow-down';

export interface SimpleViewOptions {
    /** The node for an icon. Defaults to small inline SVG icons; an app can return its own icon font instead. */
    icon?: (name: IconName) => Node;
    /** Called with the message when the XML can't be shown. */
    onError?: (message: string) => void;
    /** Show the message in the view when the XML can't be shown (default true). An app that shows errors its own way passes false. */
    showError?: boolean;
}

/** A view drawn into an element. */
export interface SimpleView {
    /** Draws the view again from other XML, for example after an edit. */
    update(xml: string): void;
    /** Removes the view from its element. */
    destroy(): void;
}

const SVG = 'http://www.w3.org/2000/svg';

/** Icon paths on a 16 × 16 grid, drawn with the text colour. */
const ICON_PATHS: Record<IconName, string> = {
    user: 'M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5.5 6.5c0-3 2.5-4.5 5.5-4.5s5.5 1.5 5.5 4.5',
    file: 'M4 1.5h5l3.5 3.5v9.5h-8.5v-13ZM9 1.5V5h3.5',
    info: 'M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM8 7v4.5M8 4.5v.5',
    play: 'M4.5 2.5v11l9-5.5-9-5.5Z',
    'arrow-down': 'M8 2v11.5M3.5 9 8 13.5 12.5 9'
};

export function defaultIcon(name: IconName): Node {
    const svg = document.createElementNS(SVG, 'svg');
    const path = document.createElementNS(SVG, 'path');

    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    path.setAttribute('d', ICON_PATHS[name]);
    svg.appendChild(path);

    return svg;
}

/** The icon from the app or the default, marked with fsv-icon. */
export function icon(options: SimpleViewOptions, name: IconName): Node {
    const node = (options.icon || defaultIcon)(name);

    if (node.nodeType === Node.ELEMENT_NODE) {
        (node as Element).classList.add('fsv-icon', `fsv-icon-${name}`);
    }

    return node;
}

/** A new element with classes and, optionally, its text. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

export function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
    const element = document.createElementNS(SVG, tag);

    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));

    return element;
}

/** A line of a box: an icon and its text. */
export function line(options: SimpleViewOptions, name: IconName, text: string, className = ''): HTMLDivElement {
    const row = el('div', `fsv-line ${className}`.trim());

    row.append(icon(options, name), el('span', undefined, text));

    return row;
}

/** Positions an absolutely placed element. */
export function place(element: HTMLElement, box: { x: number; y: number; width?: number; height?: number }): void {
    element.style.left = `${box.x}px`;
    element.style.top = `${box.y}px`;

    if (box.width !== undefined) {
        element.style.width = `${box.width}px`;
    }

    if (box.height !== undefined) {
        element.style.height = `${box.height}px`;
    }
}

/** The message for XML that can't be shown. */
export function errorMessage(error: unknown): string {
    return `Failed to show the simple view: ${(error as Error)?.message || 'Unknown error'}`;
}

/**
 * Draws a view into a root element of its own inside the container, and
 * draws it again on update. A model that can't be shown gives an error box
 * (unless showError is false) and onError, never an exception.
 */
export function mountView(container: HTMLElement, className: string, xml: string, options: SimpleViewOptions, draw: (root: HTMLElement, xml: string) => void): SimpleView {
    const root = el('div', `fsv ${className}`);

    const render = (source: string) => {
        root.replaceChildren();

        if (!source?.trim()) {
            return;
        }

        try {
            draw(root, source);
        } catch (error) {
            const message = errorMessage(error);

            root.replaceChildren();

            if (options.showError !== false) {
                const box = el('div', 'fsv-error', message);

                box.setAttribute('role', 'alert');
                root.appendChild(box);
            }

            options.onError?.(message);
        }
    };

    container.replaceChildren(root);
    render(xml);

    return {
        update: render,
        destroy: () => root.remove()
    };
}

/** Badges for an item a user starts, that can repeat or that is required. */
export function badges(item: { manual: boolean; repeats: boolean; required: boolean }): HTMLDivElement | undefined {
    const texts = [item.manual && 'Started by a user', item.repeats && 'Can repeat', item.required && 'Required'].filter(Boolean) as string[];

    if (!texts.length) {
        return undefined;
    }

    const box = el('div', 'fsv-badges');

    box.append(...texts.map((text) => el('span', 'fsv-badge', text)));

    return box;
}
