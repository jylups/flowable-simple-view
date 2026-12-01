/**
 * Plain-language outlines of Flowable models: who works each task, which
 * screen it shows, what starts it and where the flow branches, read from the
 * BPMN or CMMN XML.
 */

const FLOWABLE = 'http://flowable.org/bpmn';
const FLOWABLE_CMMN = 'http://flowable.org/cmmn';

/** A box of an outline: a task, step, event or stage. */
export interface OutlineBox {
    id: string;
    /** The element type, for example userTask or humanTask. */
    kind: string;
    /** The kind in plain words, for example Task, Automatic step or Runs process. */
    kindLabel: string;
    /** The name, with run-time values shown as [variable]. */
    name: string;
    /** Who works it, in plain words. */
    persona?: string;
    /** More about who works it, when the persona comes from a lane. */
    personaDetail?: string;
    /** The form or page it shows. */
    screen?: string;
    /** Another line, for example the process it runs. */
    detail?: string;
}

/** A node of a process flow. */
export interface FlowNode extends OutlineBox {
    shape: 'task' | 'gateway' | 'event';
}

/** An arrow of a process flow, with the branch in plain words. */
export interface FlowEdge {
    id: string;
    from: string;
    to: string;
    label?: string;
}

/** A connected part of a process: the main flow, or an event subprocess. */
export interface FlowSection {
    title?: string;
    nodes: FlowNode[];
    edges: FlowEdge[];
}

export interface ProcessOutline {
    name: string;
    sections: FlowSection[];
}

/** A plan item of a case plan. */
export interface CaseItem extends OutlineBox {
    /** What starts it, one line per entry criterion. */
    startsWhen: string[];
    repeats: boolean;
    /** A user starts it (manual activation). */
    manual: boolean;
    required: boolean;
    /** The items of a stage, in rows: each row starts after items of earlier rows. */
    rows?: CaseItem[][];
    /** The event listeners of a stage. */
    events?: CaseItem[];
}

export interface CaseOutline {
    name: string;
    /** The case plan itself, as a stage. */
    plan: CaseItem;
}

/** The element's local name, without its prefix. */
function localName(element: Element): string {
    return element.localName;
}

function childElements(element: Element, ...names: string[]): Element[] {
    return Array.from(element.children).filter((child) => !names.length || names.includes(localName(child)));
}

function parse(xml: string): Document {
    const document = new DOMParser().parseFromString(xml, 'application/xml');

    if (document.getElementsByTagName('parsererror').length) {
        throw new Error('The model is not well-formed XML');
    }

    return document;
}

/** "orderReviewer" → "Order reviewer". */
export function humanize(identifier: string): string {
    const words = identifier
        .replace(/[_-]+/g, ' ')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .trim()
        .toLowerCase();

    return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A name with its run-time values shown as [variable]: "Approve ${orderId}" → "Approve [orderId]". */
export function plainName(text: string | null | undefined): string {
    return (text || '')
        .replace(/\$\{\s*([A-Za-z_][\w.]*)\s*\}/g, '[$1]')
        .replace(/\$\{[^}]*\}/g, '[…]')
        .replace(/\s+/g, ' ')
        .trim();
}

/** An expression in plain words, shortened: ${vars:equals(decision, "REJECTED")} → decision is REJECTED. */
export function plainCondition(expression: string | null | undefined): string {
    let text = (expression || '')
        .trim()
        .replace(/^\$\{([\s\S]*)\}$/, '$1')
        .trim();

    text = text
        .replace(/vars:(?:equals|eq)\(\s*'?(\w+)'?\s*,\s*["']([^"']*)["']\s*\)/g, '$1 is $2')
        .replace(/vars:(?:notEquals|ne)\(\s*'?(\w+)'?\s*,\s*["']([^"']*)["']\s*\)/g, '$1 is not $2')
        .replace(/!\s*vars:exists\(\s*'?(\w+)'?\s*\)/g, '$1 is not set')
        .replace(/vars:exists\(\s*'?(\w+)'?\s*\)/g, '$1 is set')
        .replace(/vars:isNotEmpty\(\s*'?(\w+)'?\s*\)/g, '$1 is not empty')
        .replace(/vars:isEmpty\(\s*'?(\w+)'?\s*\)/g, '$1 is empty')
        .replace(/\s*&&\s*/g, ' and ')
        .replace(/\s*\|\|\s*/g, ' or ')
        .replace(/\s*==\s*/g, ' is ')
        .replace(/\s*!=\s*/g, ' is not ')
        .replace(/ is not (?:''|"")/g, ' is not empty')
        .replace(/ is (?:''|"")/g, ' is empty')
        .replace(/ is not null\b/g, ' is set')
        .replace(/ is null\b/g, ' is not set')
        .replace(/\s+/g, ' ');

    // the same check twice says it once: "x is not set or x is not set" → "x is not set"
    text = [...new Set(text.split(' or ').map((part) => [...new Set(part.split(' and '))].join(' and ')))].join(' or ');

    return text.length > 80 ? text.slice(0, 79) + '…' : text;
}

/** Who works a task, from its candidate groups and users and its assignee. */
export function personaOf(element: Element, namespace: string): string | undefined {
    const parts: string[] = [];
    const groups = element.getAttributeNS(namespace, 'candidateGroups');
    const users = element.getAttributeNS(namespace, 'candidateUsers');
    const assignee = element.getAttributeNS(namespace, 'assignee');

    if (groups) {
        parts.push(
            groups
                .split(',')
                .map((group) => plainName(group.trim()))
                .join(' or ')
        );
    }

    if (users) {
        parts.push(
            'Users ' +
                users
                    .split(',')
                    .map((user) => plainName(user.trim()))
                    .join(', ')
        );
    }

    if (assignee) {
        parts.push(assigneeInWords(assignee));
    }

    return parts.length ? parts.join(' · ') : undefined;
}

function assigneeInWords(assignee: string): string {
    const variable = assignee.match(/^\$\{\s*([A-Za-z_]\w*)\s*\}$/);

    if (variable) {
        return variable[1] === 'initiator' ? 'The one who started it' : humanize(variable[1]);
    }

    if (/currentWorkflowUser|getCurrentUserId|authenticatedUserId/.test(assignee)) {
        return 'The current user';
    }

    if (!assignee.includes('${')) {
        return assignee;
    }

    return 'Assigned by a rule';
}

/** The form or page a task shows: a key starting with / is a page. */
export function screenOf(formKey: string | null | undefined): string | undefined {
    if (!formKey) {
        return undefined;
    }

    if (formKey.includes('${')) {
        return 'Form chosen at run time';
    }

    return formKey.startsWith('/') ? `Page ${formKey}` : `Form ${formKey}`;
}

// ---------------------------------------------------------------- processes

const TASK_KINDS: Record<string, string> = {
    userTask: 'Task',
    manualTask: 'Manual task',
    task: 'Task',
    serviceTask: 'Automatic step',
    scriptTask: 'Script',
    businessRuleTask: 'Decision',
    sendTask: 'Sends a message',
    receiveTask: 'Waits for a message',
    callActivity: 'Runs process',
    subProcess: 'Subprocess',
    transaction: 'Subprocess'
};

const GATEWAY_KINDS: Record<string, string> = {
    exclusiveGateway: 'One way',
    inclusiveGateway: 'One or more ways',
    parallelGateway: 'All ways',
    eventBasedGateway: 'First event',
    complexGateway: 'Rule'
};

const EVENT_KINDS = ['startEvent', 'endEvent', 'intermediateCatchEvent', 'intermediateThrowEvent', 'boundaryEvent'];

/** "timerEventDefinition" → "Timer". */
function eventTrigger(event: Element): string | undefined {
    const definition = childElements(event).find((child) => localName(child).endsWith('EventDefinition'));

    return definition ? humanize(localName(definition).replace('EventDefinition', '')) : undefined;
}

function eventLabel(event: Element): string {
    const name = plainName(event.getAttribute('name'));
    const trigger = eventTrigger(event);
    const kind = localName(event);

    if (name) {
        return name;
    }

    if (kind === 'startEvent') {
        return trigger ? `${trigger} starts it` : 'Start';
    }

    if (kind === 'endEvent') {
        return trigger ? `End (${trigger.toLowerCase()})` : 'End';
    }

    return trigger || 'Event';
}

/** The outline of a BPMN process model: its flow, and each event subprocess on its own. */
export function processOutline(xml: string): ProcessOutline {
    const document = parse(xml);
    const processes = Array.from(document.getElementsByTagNameNS('*', 'process'));

    if (!processes.length) {
        throw new Error('The model has no BPMN process');
    }

    const lanes = new Map<string, string>();

    Array.from(document.getElementsByTagNameNS('*', 'lane')).forEach((lane) => {
        Array.from(lane.getElementsByTagNameNS('*', 'flowNodeRef')).forEach((ref) => lanes.set((ref.textContent || '').trim(), plainName(lane.getAttribute('name'))));
    });

    const sections: FlowSection[] = [];
    const main = processes.find((process) => process.getAttribute('isExecutable') !== 'false') || processes[0];

    processes.forEach((process) => {
        const section: FlowSection = { title: processes.length > 1 ? plainName(process.getAttribute('name')) || undefined : undefined, nodes: [], edges: [] };
        const eventSubprocesses: Element[] = [];

        collectFlow(process, section, lanes, eventSubprocesses, '');
        sections.push(collapsePassThrough(section));

        eventSubprocesses.forEach((subprocess) => {
            const start = childElements(subprocess, 'startEvent')[0];
            const when = start ? eventLabel(start) : 'an event';
            const subSection: FlowSection = { title: `${plainName(subprocess.getAttribute('name')) || 'Event subprocess'} (starts on: ${when})`, nodes: [], edges: [] };

            collectFlow(subprocess, subSection, lanes, [], '');
            sections.push(collapsePassThrough(subSection));
        });
    });

    return { name: plainName(main.getAttribute('name')) || main.getAttribute('id') || 'Process', sections };
}

/** Pass-through nodes: the start and end of an embedded subprocess, replaced by the arrows through them. */
const PASS_THROUGH = 'passThrough';

function collectFlow(container: Element, section: FlowSection, lanes: Map<string, string>, eventSubprocesses: Element[], within: string): void {
    const embedded: Element[] = [];

    childElements(container).forEach((element) => {
        const kind = localName(element);
        const id = element.getAttribute('id') || '';

        if (kind === 'subProcess' && element.getAttribute('triggeredByEvent') === 'true') {
            eventSubprocesses.push(element);
            return;
        }

        if (kind === 'subProcess' || kind === 'transaction') {
            embedded.push(element);
            return;
        }

        if (TASK_KINDS[kind]) {
            const lane = lanes.get(id);
            const persona = personaOf(element, FLOWABLE);
            const called = element.getAttribute('calledElement');

            section.nodes.push({
                id,
                kind,
                kindLabel: TASK_KINDS[kind],
                shape: 'task',
                name: plainName(element.getAttribute('name')) || id,
                persona: lane || persona,
                personaDetail: lane && persona && persona !== lane ? persona : undefined,
                screen: screenOf(element.getAttributeNS(FLOWABLE, 'formKey')),
                detail: [called ? `Runs process ${called}` : '', within ? `In ${within}` : ''].filter(Boolean).join(' · ') || undefined
            });
        } else if (GATEWAY_KINDS[kind]) {
            section.nodes.push({ id, kind, kindLabel: GATEWAY_KINDS[kind], shape: 'gateway', name: plainName(element.getAttribute('name')) });
        } else if (EVENT_KINDS.includes(kind)) {
            section.nodes.push({ id, kind, kindLabel: kind === 'boundaryEvent' ? 'If' : 'Event', shape: 'event', name: eventLabel(element) });

            if (kind === 'boundaryEvent') {
                const host = element.getAttribute('attachedToRef') || '';
                const trigger = (eventTrigger(element) || 'event').toLowerCase();

                section.edges.push({ id: `${id}-attached`, from: host, to: id, label: element.getAttribute('cancelActivity') === 'false' ? `${trigger}, meanwhile` : trigger });
            }
        } else if (kind === 'sequenceFlow') {
            section.edges.push({ id, from: element.getAttribute('sourceRef') || '', to: element.getAttribute('targetRef') || '', label: flowLabel(element, container) });
        }
    });

    // an embedded subprocess shows its steps in the flow: arrows into it go to its start, arrows out of it leave from its end
    embedded.forEach((subprocess) => {
        const id = subprocess.getAttribute('id') || '';
        const name = plainName(subprocess.getAttribute('name')) || id;
        const before = section.nodes.length;

        collectFlow(subprocess, section, lanes, eventSubprocesses, name);

        const inner = section.nodes.slice(before);
        const starts = inner.filter((node) => node.kind === 'startEvent');
        const ends = inner.filter((node) => node.kind === 'endEvent');

        starts.concat(ends).forEach((node) => (node.kind = PASS_THROUGH));
        section.nodes.push({ id, kind: PASS_THROUGH, kindLabel: '', shape: 'event', name });
        starts.forEach((start) => section.edges.push({ id: `${id}-in-${start.id}`, from: id, to: start.id }));
        ends.forEach((end) => section.edges.push({ id: `${id}-out-${end.id}`, from: end.id, to: `${id}#out` }));
        section.nodes.push({ id: `${id}#out`, kind: PASS_THROUGH, kindLabel: '', shape: 'event', name });
        section.edges.filter((edge) => edge.from === id && !edge.id.startsWith(`${id}-in-`)).forEach((edge) => (edge.from = `${id}#out`));
    });
}

function flowLabel(flow: Element, container: Element): string | undefined {
    const name = plainName(flow.getAttribute('name'));

    if (name) {
        return name;
    }

    const id = flow.getAttribute('id');
    const source = childElements(container).find((element) => element.getAttribute('id') === flow.getAttribute('sourceRef'));

    if (source && source.getAttribute('default') === id) {
        return 'Otherwise';
    }

    const condition = childElements(flow, 'conditionExpression')[0];

    return condition ? plainCondition(condition.textContent) : undefined;
}

/** Replaces each pass-through node by arrows from its sources straight to its targets. */
function collapsePassThrough(section: FlowSection): FlowSection {
    let nodes = section.nodes;
    let edges = section.edges;

    nodes
        .filter((node) => node.kind === PASS_THROUGH)
        .forEach((node) => {
            const incoming = edges.filter((edge) => edge.to === node.id);
            const outgoing = edges.filter((edge) => edge.from === node.id);
            const rest = edges.filter((edge) => edge.to !== node.id && edge.from !== node.id);
            const through = incoming.flatMap((into) => outgoing.map((out) => ({ id: `${into.id}>${out.id}`, from: into.from, to: out.to, label: into.label || out.label })));

            edges = rest.concat(through);
            nodes = nodes.filter((other) => other !== node);
        });

    const ids = new Set(nodes.map((node) => node.id));

    return { title: section.title, nodes, edges: edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)) };
}

// ---------------------------------------------------------------- case plans

const ITEM_KINDS: Record<string, string> = {
    humanTask: 'Task',
    task: 'Task',
    processTask: 'Runs process',
    caseTask: 'Runs case',
    decisionTask: 'Decision',
    serviceTask: 'Automatic step',
    milestone: 'Milestone',
    stage: 'Stage',
    planFragment: 'Group',
    timerEventListener: 'Timer',
    userEventListener: 'User action',
    genericEventListener: 'Event',
    signalEventListener: 'Signal',
    variableEventListener: 'Variable change',
    eventListener: 'Event'
};

const EVENT_LISTENERS = ['timerEventListener', 'userEventListener', 'genericEventListener', 'signalEventListener', 'variableEventListener', 'eventListener'];

/** "complete" → "completes", in the voice of the source's kind. */
function eventInWords(event: string, sourceKind: string): string {
    if (event === 'occur') {
        return sourceKind === 'milestone' ? 'is reached' : 'happens';
    }

    const words: Record<string, string> = {
        complete: 'completes',
        start: 'starts',
        exit: 'exits',
        terminate: 'is ended',
        create: 'is created',
        enable: 'becomes available',
        disable: 'is disabled',
        manualStart: 'is started by a user',
        fault: 'fails',
        suspend: 'is suspended',
        resume: 'resumes',
        reactivate: 'is reactivated',
        parentSuspend: 'has its stage suspended',
        parentResume: 'has its stage resumed'
    };

    return words[event] || event;
}

/** The outline of a CMMN case plan: its stages, and in each the items in the order their sentries start them. */
export function caseOutline(xml: string): CaseOutline {
    const document = parse(xml);
    const plan = document.getElementsByTagNameNS('*', 'casePlanModel')[0];

    if (!plan) {
        throw new Error('The model has no CMMN case plan');
    }

    const definitions = new Map<string, Element>();

    Array.from(document.getElementsByTagNameNS('*', '*')).forEach((element) => {
        if (ITEM_KINDS[localName(element)] && element.getAttribute('id')) {
            definitions.set(element.getAttribute('id')!, element);
        }
    });

    // every plan item, for the names and kinds the sentries refer to
    const planItems = new Map<string, { name: string; kind: string }>();

    Array.from(document.getElementsByTagNameNS('*', 'planItem')).forEach((planItem) => {
        const definition = definitions.get(planItem.getAttribute('definitionRef') || '');

        planItems.set(planItem.getAttribute('id') || '', {
            name: plainName(planItem.getAttribute('name')) || plainName(definition?.getAttribute('name')) || planItem.getAttribute('id') || '',
            kind: definition ? localName(definition) : ''
        });
    });

    const name = plainName(plan.getAttribute('name')) || 'Case plan';
    const root: CaseItem = { id: plan.getAttribute('id') || 'casePlanModel', kind: 'stage', kindLabel: 'Case', name, startsWhen: ['When the case starts'], repeats: false, manual: false, required: false };

    fillStage(root, plan, definitions, planItems, true);

    return { name, plan: root };
}

function fillStage(stage: CaseItem, element: Element, definitions: Map<string, Element>, planItems: Map<string, { name: string; kind: string }>, isPlan: boolean): void {
    const sentries = new Map(childElements(element, 'sentry').map((sentry) => [sentry.getAttribute('id') || '', sentry]));
    const items: CaseItem[] = [];
    const sources = new Map<CaseItem, string[]>();

    childElements(element, 'planItem').forEach((planItem) => {
        const definition = definitions.get(planItem.getAttribute('definitionRef') || '');

        if (!definition) {
            return;
        }

        const kind = localName(definition);
        const control = [childElements(planItem, 'itemControl')[0], childElements(definition, 'defaultControl')[0]].filter(Boolean) as Element[];
        const hasRule = (rule: string) => control.some((item) => childElements(item, rule).length > 0);
        const entry = childElements(planItem, 'entryCriterion')
            .map((criterion) => sentries.get(criterion.getAttribute('sentryRef') || ''))
            .filter(Boolean) as Element[];
        const processRef = definition.getAttribute('processRef') || childElements(definition, 'processRefExpression')[0]?.textContent?.trim();
        const caseRef = definition.getAttribute('caseRef') || childElements(definition, 'caseRefExpression')[0]?.textContent?.trim();
        const decisionRef = definition.getAttribute('decisionRef') || childElements(definition, 'decisionRefExpression')[0]?.textContent?.trim();

        const item: CaseItem = {
            id: planItem.getAttribute('id') || '',
            kind,
            kindLabel: ITEM_KINDS[kind] || humanize(kind),
            name: planItems.get(planItem.getAttribute('id') || '')?.name || kind,
            persona: kind === 'humanTask' ? personaOf(definition, FLOWABLE_CMMN) : undefined,
            screen: kind === 'humanTask' ? screenOf(definition.getAttributeNS(FLOWABLE_CMMN, 'formKey')) : undefined,
            detail: processRef ? `Runs process ${processRef}` : caseRef ? `Runs case ${caseRef}` : decisionRef ? `Decision ${decisionRef}` : undefined,
            startsWhen: entry.length ? entry.map((sentry) => sentryInWords(sentry, planItems)) : [EVENT_LISTENERS.includes(kind) ? 'When it happens' : isPlan ? 'When the case starts' : 'When its stage starts'],
            repeats: hasRule('repetitionRule'),
            manual: hasRule('manualActivationRule'),
            required: hasRule('requiredRule')
        };

        sources.set(
            item,
            entry.flatMap((sentry) => childElements(sentry, 'planItemOnPart').map((part) => part.getAttribute('sourceRef') || ''))
        );

        if (kind === 'stage') {
            fillStage(item, definition, definitions, planItems, false);
        }

        items.push(item);
    });

    stage.events = items.filter((item) => EVENT_LISTENERS.includes(item.kind));
    stage.rows = rowsBySentries(
        items.filter((item) => !EVENT_LISTENERS.includes(item.kind)),
        sources
    );
}

function sentryInWords(sentry: Element, planItems: Map<string, { name: string; kind: string }>): string {
    const parts = childElements(sentry).flatMap((part) => {
        if (localName(part) === 'planItemOnPart') {
            const source = planItems.get(part.getAttribute('sourceRef') || '');
            const event = (childElements(part, 'standardEvent')[0]?.textContent || 'complete').trim();

            return [`after ${source?.name || part.getAttribute('sourceRef')} ${eventInWords(event, source?.kind || '')}`];
        }

        if (localName(part) === 'caseFileItemOnPart') {
            return [`when ${part.getAttribute('sourceRef')} changes`];
        }

        if (localName(part) === 'ifPart') {
            return [`if ${plainCondition(childElements(part, 'condition')[0]?.textContent)}`];
        }

        return [];
    });
    const text = parts.join(' and ') || 'when its condition is met';

    return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The items of a stage in rows: an item goes in the row after the latest of
 * the items in this stage that start it; the rest keep the model's order.
 */
function rowsBySentries(items: CaseItem[], sources: Map<CaseItem, string[]>): CaseItem[][] {
    const byId = new Map(items.map((item) => [item.id, item]));
    const rowOf = new Map<CaseItem, number>();
    const visiting = new Set<CaseItem>();

    const row = (item: CaseItem): number => {
        if (rowOf.has(item)) {
            return rowOf.get(item)!;
        }

        if (visiting.has(item)) {
            return 0;
        }

        visiting.add(item);
        const before = (sources.get(item) || []).map((id) => byId.get(id)).filter((source): source is CaseItem => !!source && source !== item);
        const value = before.length ? Math.max(...before.map((source) => row(source) + 1)) : 0;
        visiting.delete(item);
        rowOf.set(item, value);

        return value;
    };

    const rows: CaseItem[][] = [];

    items.forEach((item) => {
        const index = row(item);

        (rows[index] = rows[index] || []).push(item);
    });

    // in a row, the boxes come before the stages (a stage takes the whole width)
    return rows.filter(Boolean).map((items) => [...items.filter((item) => item.kind !== 'stage'), ...items.filter((item) => item.kind === 'stage')]);
}
