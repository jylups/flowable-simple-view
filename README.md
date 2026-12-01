# @jylups/flowable-simple-view

[![CI](https://github.com/jylups/flowable-simple-view/actions/workflows/ci.yml/badge.svg)](https://github.com/jylups/flowable-simple-view/actions/workflows/ci.yml)

A plain-language box view of Flowable BPMN processes and CMMN case plans, for
people who don't read BPMN or CMMN diagrams.

> **Status:** in development; the first release will be 0.1.0.

![A purchase request process in the Simple view, light](docs/process-light.jpg)
![The same process, dark](docs/process-dark.jpg)

- **A process** reads left to right: each task in a box with who works it (its
  lane, or its candidate groups and assignee in words) and the form or page it
  shows, the branches named on the arrows, loops drawn back underneath, and
  each event subprocess as its own flow.
- **A case plan** reads as its stages: in each, the items in the order their
  sentries start them, with what starts each one in plain words, who works it,
  its screen, and whether a user starts it, it repeats or it is required.

It reads the model XML with the browser's `DOMParser` and draws plain DOM and
SVG. It has no framework and no runtime dependencies, and doesn't use bpmn-js,
cmmn-js, diagram-js or moddle.

## Install

```sh
npm install @jylups/flowable-simple-view
```

## Use

```ts
import { renderProcessOutline } from '@jylups/flowable-simple-view/bpmn';
import { renderCaseOutline } from '@jylups/flowable-simple-view/cmmn';
import '@jylups/flowable-simple-view/simple-view.css';

const view = renderProcessOutline(document.querySelector('#simple-view'), bpmnXml);

view.update(changedXml); // draw it again, for example after an edit
view.destroy();          // empty the element
```

`renderCaseOutline(element, cmmnXml)` works the same way for a case plan.

XML that doesn't parse shows an error box in the element instead of throwing,
so a view that follows a file being edited keeps working.

### Options

| Option | What it does |
|---|---|
| `icon(name)` | Returns the node for an icon (`user`, `file`, `info`, `play`, `arrow-down`). Defaults to small inline SVG icons; an app can return its own icon font instead. |
| `boxSize`, `columnGap` | Sizes of the process view's boxes and the room between columns for branch names. |
| `onError(message)` | Called when the XML can't be shown. |
| `showError` | `false` leaves the error message to the app (default `true`: an error box in the view). |

### Without the DOM view

The outlines themselves are plain objects, for apps that draw them their own
way:

```ts
import { processOutline } from '@jylups/flowable-simple-view/bpmn';
import { caseOutline } from '@jylups/flowable-simple-view/cmmn';
import { layoutFlow, plainCondition } from '@jylups/flowable-simple-view/core';
```

## Styling

Every class starts with `fsv-`. Colours and sizes are custom properties on
`.fsv`, so an app restyles the view by setting them on the element or any
ancestor:

| Property | Used for |
|---|---|
| `--fsv-surface` | Box background |
| `--fsv-surface-ground` | Stage background |
| `--fsv-border` | Box and stage borders |
| `--fsv-text` | Text |
| `--fsv-text-secondary` | Kinds, arrows, secondary lines |
| `--fsv-accent` | The edge of task boxes |
| `--fsv-font-size` | Base font size |

For example, an app with a PrimeNG theme:

```css
.fsv {
  --fsv-surface: var(--surface-card);
  --fsv-surface-ground: var(--surface-ground);
  --fsv-border: var(--surface-border);
  --fsv-text: var(--text-color);
  --fsv-text-secondary: var(--text-color-secondary);
  --fsv-accent: var(--primary-color);
}
```

The defaults are light, and dark when the system prefers dark. An app with its
own theme switch sets `data-fsv-theme="dark"` or `data-fsv-theme="light"` on
the element or an ancestor.

## Development

```sh
npm install
npm run all    # lint, type check, tests, build, and a check of what npm would publish
npm run dev    # tests in watch mode
npm run demo   # the made-up models of test/fixtures in the Simple view, light and dark
```

Releases: see [RELEASING.md](RELEASING.md).

## License

MIT
