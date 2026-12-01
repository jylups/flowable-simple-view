import { describe, expect, it } from 'vitest';
import { caseOutline, humanize, layoutFlow, personaOf, plainCondition, plainName, processOutline, screenOf } from '../src/index.js';
import type { CaseItem } from '../src/index.js';
import { fixture } from './fixture.js';

function allItems(stage: CaseItem): CaseItem[] {
    return (stage.rows || []).flat().flatMap((item) => [item, ...(item.kind === 'stage' ? allItems(item) : [])]);
}

describe('plain words', () => {
    it('shows run-time values as [variable]', () => {
        expect(plainName('Approve ${orderId} for ${firstName} ${lastName}')).toBe('Approve [orderId] for [firstName] [lastName]');
        expect(plainName('Order ${a ? b : c}')).toBe('Order […]');
        expect(plainName(null)).toBe('');
    });

    it('puts identifiers and conditions in words', () => {
        expect(humanize('orderReviewer')).toBe('Order reviewer');
        expect(humanize('order_status-code')).toBe('Order status code');
        expect(plainCondition('${vars:equals(reviewOutcome, "REJECTED")}')).toBe('reviewOutcome is REJECTED');
        expect(plainCondition('${vars:notEquals(reviewOutcome, "REJECTED")}')).toBe('reviewOutcome is not REJECTED');
        expect(plainCondition("${vars:exists('overdue') && overdue}")).toBe('overdue is set and overdue');
        expect(plainCondition("${!vars:exists('paid') || paid != true}")).toBe('paid is not set or paid is not true');
        expect(plainCondition("${approver == null || approver == ''}")).toBe('approver is not set or approver is empty');
        expect(plainCondition("${!vars:exists('approver') || approver == null || approver == ''}")).toBe('approver is not set or approver is empty');
        expect(plainCondition('${vars:isNotEmpty(items)}')).toBe('items is not empty');
        expect(plainCondition('${' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `amount${i} > 1000`).join(' && ') + '}')).toMatch(/^.{79}…$/);
    });

    it('says who works a task and which screen it shows', () => {
        const task = (attributes: string) =>
            new DOMParser().parseFromString(`<userTask xmlns:flowable="http://flowable.org/bpmn" ${attributes}/>`, 'application/xml').documentElement;

        expect(personaOf(task('flowable:candidateGroups="APPROVER,FINANCE" flowable:assignee="${orderReviewer}"'), 'http://flowable.org/bpmn')).toBe('APPROVER or FINANCE · Order reviewer');
        expect(personaOf(task('flowable:candidateUsers="alice, bob"'), 'http://flowable.org/bpmn')).toBe('Users alice, bob');
        expect(personaOf(task('flowable:assignee="${initiator}"'), 'http://flowable.org/bpmn')).toBe('The one who started it');
        expect(personaOf(task('flowable:assignee="${currentWorkflowUser.id}"'), 'http://flowable.org/bpmn')).toBe('The current user');
        expect(personaOf(task('flowable:assignee="${rules.pick(order)}"'), 'http://flowable.org/bpmn')).toBe('Assigned by a rule');
        expect(personaOf(task('flowable:assignee="carol"'), 'http://flowable.org/bpmn')).toBe('carol');
        expect(personaOf(task(''), 'http://flowable.org/bpmn')).toBeUndefined();

        expect(screenOf('/purchases/review')).toBe('Page /purchases/review');
        expect(screenOf('purchaseRequestForm')).toBe('Form purchaseRequestForm');
        expect(screenOf('${formKey}')).toBe('Form chosen at run time');
        expect(screenOf(null)).toBeUndefined();
    });
});

describe('processes', () => {
    it('outlines a process: its tasks with who works them and their screen, and named branches', () => {
        const outline = processOutline(fixture('purchase-request.bpmn'));
        const main = outline.sections[0];
        const userTasks = main.nodes.filter((node) => node.kind === 'userTask');

        expect(outline.name).toBe('Purchase Request');
        expect(main.title).toBeUndefined();
        expect(userTasks.map((task) => task.id)).toEqual(['submitRequest', 'reviewRequest', 'escalateRequest', 'reworkRequest']);
        userTasks.forEach((task) => {
            expect(task.persona, `${task.name} persona`).toBeTruthy();
            expect(task.screen, `${task.name} screen`).toBeTruthy();
        });

        const review = main.nodes.find((node) => node.id === 'reviewRequest')!;
        expect(review.name).toBe('Review [itemName] request');
        expect(review.persona).toBe('Approver');
        expect(review.personaDetail).toBe('APPROVER or FINANCE · Approver');
        expect(review.screen).toBe('Page /purchases/review');

        const escalate = main.nodes.find((node) => node.id === 'escalateRequest')!;
        expect(escalate.persona).toBe('MANAGER');
        expect(escalate.personaDetail).toBeUndefined();

        expect(main.nodes.find((node) => node.id === 'reworkRequest')!.screen).toBe('Form chosen at run time');
        expect(main.nodes.find((node) => node.id === 'receiveGoods')!.detail).toBe('Runs process goodsReceipt · In Ordering');
        expect(main.nodes.filter((node) => node.shape === 'gateway').map((node) => node.name)).toEqual(['Approved?']);
    });

    it('names the branches: by name, by condition, and the default', () => {
        const main = processOutline(fixture('purchase-request.bpmn')).sections[0];
        const label = (from: string, to: string) => main.edges.find((edge) => edge.from === from && edge.to === to)?.label;

        expect(label('decision', 'rejected')).toBe('Rejected');
        expect(label('decision', 'placeOrder')).toBe('reviewOutcome is APPROVED');
        expect(label('decision', 'reworkRequest')).toBe('Otherwise');
        expect(label('reworkRequest', 'reviewRequest')).toBeUndefined();
    });

    it('hangs boundary events on their task, and says whether the task goes on', () => {
        const main = processOutline(fixture('purchase-request.bpmn')).sections[0];
        const label = (to: string) => main.edges.find((edge) => edge.from === 'reviewRequest' && edge.to === to)?.label;

        expect(main.nodes.find((node) => node.id === 'reviewReminder')).toMatchObject({ kindLabel: 'If', shape: 'event', name: 'Timer' });
        expect(label('reviewReminder')).toBe('timer, meanwhile');
        expect(label('reviewTimeout')).toBe('timer');
    });

    it('shows an event subprocess as its own flow', () => {
        const outline = processOutline(fixture('purchase-request.bpmn'));

        expect(outline.sections.length).toBe(2);
        expect(outline.sections[1].title).toBe('Cancel request (starts on: Cancellation received)');
        expect(outline.sections[1].nodes.map((node) => node.name)).toEqual(['Cancellation received', 'Confirm cancellation', 'End (terminate)']);
        expect(outline.sections[1].nodes[1].persona).toBe('Users alice, bob');
        expect(outline.sections[0].nodes.map((node) => node.id)).not.toContain('confirmCancellation');
    });

    it('shows the steps of an embedded subprocess in the flow', () => {
        const outline = processOutline(`<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" targetNamespace="x">
            <process id="p" name="Outer">
                <startEvent id="s"/><sequenceFlow id="f1" sourceRef="s" targetRef="sub"/>
                <subProcess id="sub" name="Checks">
                    <startEvent id="ss"/><sequenceFlow id="f2" sourceRef="ss" targetRef="check"/>
                    <userTask id="check" name="Check"/><sequenceFlow id="f3" sourceRef="check" targetRef="se"/>
                    <endEvent id="se"/>
                </subProcess>
                <sequenceFlow id="f4" sourceRef="sub" targetRef="e"/><endEvent id="e"/>
            </process>
        </definitions>`);
        const section = outline.sections[0];

        expect(section.nodes.map((node) => node.id)).toEqual(['s', 'e', 'check']);
        expect(section.nodes[2].detail).toBe('In Checks');
        expect(section.edges.map((edge) => `${edge.from}>${edge.to}`).sort()).toEqual(['check>e', 's>check']);
    });

    it('shows each pool of a collaboration as its own flow, named after the executable process', () => {
        const outline = processOutline(fixture('supplier-collaboration.bpmn'));

        expect(outline.name).toBe('Buyer');
        expect(outline.sections.map((section) => section.title)).toEqual(['Buyer', 'Supplier']);
        expect(outline.sections[0].nodes.map((node) => node.kindLabel)).toEqual(['Event', 'Sends a message', 'Waits for a message', 'Decision', 'Event']);
        expect(outline.sections[1].nodes.filter((node) => node.shape === 'gateway').map((node) => node.kindLabel)).toEqual(['All ways', 'All ways']);
        expect(outline.sections[1].nodes.map((node) => node.kindLabel)).toContain('Manual task');
        expect(outline.sections[1].nodes.map((node) => node.kindLabel)).toContain('Script');
    });

    it('rejects a model that is not a process', () => {
        expect(() => processOutline(fixture('insurance-claim.cmmn'))).toThrowError(/no BPMN process/);
    });

    it('rejects XML that is not well-formed', () => {
        expect(() => processOutline(fixture('malformed.bpmn'))).toThrowError(/not well-formed/);
    });
});

describe('case plans', () => {
    it('outlines a case plan: stages, and what starts each item', () => {
        const outline = caseOutline(fixture('insurance-claim.cmmn'));
        const items = allItems(outline.plan);
        const item = (id: string) => items.find((candidate) => candidate.id === id)!;

        expect(outline.name).toBe('Insurance Claim');
        expect(outline.plan.kindLabel).toBe('Case');
        expect(items.filter((candidate) => candidate.kind === 'stage').map((stage) => stage.name)).toEqual(['Assessment', 'Settlement']);

        expect(item('piRegister')).toMatchObject({ persona: 'CLAIMS_CLERK', screen: 'Form claimRegistration', startsWhen: ['When the case starts'] });
        expect(item('piRegistered').startsWhen).toEqual(['After Register claim completes']);
        expect(item('piAssessment').startsWhen).toEqual(['After Claim registered is reached']);
        expect(item('piSettlement').startsWhen).toEqual(['After Assessment completes']);
        expect(item('piDocuments').startsWhen).toEqual(['When claimDocumentsItem changes']);

        const assess = item('piAssessDamage');
        expect(assess).toMatchObject({ name: 'Assess damage for [policyNumber]', persona: 'Adjuster', screen: 'Page /claims/assess', startsWhen: ['When its stage starts'] });
        expect(assess.repeats).toBe(true);
        expect(assess.manual).toBe(true);
        expect(assess.required).toBe(false);

        expect(item('piQuote')).toMatchObject({ kindLabel: 'Runs process', detail: 'Runs process repairQuote', startsWhen: ['After Assess damage for [policyNumber] completes and if repairable is true'] });
        expect(item('piCoverage')).toMatchObject({ kindLabel: 'Decision', detail: 'Decision coverageRules', required: true });
        expect(item('piFraud')).toMatchObject({ kindLabel: 'Runs case', detail: 'Runs case fraudInvestigation', startsWhen: ['If fraudScore > 80'] });
        expect(item('piApprove').persona).toBe('CLAIMS_MANAGER or FINANCE');
        expect(item('piPay')).toMatchObject({ kindLabel: 'Task', startsWhen: ['After Approve payment completes'] });
    });

    it('orders a stage by its sentries: an item comes after the items that start it', () => {
        const outline = caseOutline(fixture('insurance-claim.cmmn'));
        const rowOf = (stage: CaseItem, id: string) => stage.rows!.findIndex((row) => row.some((item) => item.id === id));
        const assessment = allItems(outline.plan).find((item) => item.id === 'piAssessment')!;

        expect(rowOf(outline.plan, 'piRegister')).toBe(0);
        expect(rowOf(outline.plan, 'piDocuments')).toBe(0);
        expect(rowOf(outline.plan, 'piRegistered')).toBe(1);
        expect(rowOf(outline.plan, 'piAssessment')).toBe(2);
        expect(rowOf(outline.plan, 'piSettlement')).toBe(3);

        expect(rowOf(assessment, 'piAssessDamage')).toBe(0);
        expect(rowOf(assessment, 'piFraud')).toBe(0);
        expect(rowOf(assessment, 'piQuote')).toBe(1);
        expect(rowOf(assessment, 'piCoverage')).toBe(1);
    });

    it('lists the event listeners of each stage apart from its rows', () => {
        const outline = caseOutline(fixture('insurance-claim.cmmn'));
        const assessment = allItems(outline.plan).find((item) => item.id === 'piAssessment')!;

        expect(outline.plan.events!.map((event) => `${event.kindLabel}: ${event.name}`)).toEqual(['User action: Claim withdrawn']);
        expect(outline.plan.events![0].startsWhen).toEqual(['When it happens']);
        expect(assessment.events!.map((event) => `${event.kindLabel}: ${event.name}`)).toEqual(['Timer: Assessment deadline']);
        expect(allItems(outline.plan).map((item) => item.id)).not.toContain('piWithdraw');
    });

    it('puts the stages of a row after its boxes', () => {
        const outline = caseOutline(`<definitions xmlns="http://www.omg.org/spec/CMMN/20151109/MODEL" targetNamespace="x">
            <case id="c"><casePlanModel id="plan" name="Plan">
                <planItem id="piStage" definitionRef="stage"/>
                <planItem id="piTask" definitionRef="task"/>
                <stage id="stage" name="Stage"/>
                <humanTask id="task" name="Task"/>
            </casePlanModel></case>
        </definitions>`);

        expect(outline.plan.rows![0].map((item) => item.id)).toEqual(['piTask', 'piStage']);
    });

    it('rejects a model that is not a case plan', () => {
        expect(() => caseOutline(fixture('purchase-request.bpmn'))).toThrowError(/no CMMN case plan/);
    });
});

describe('flow layout', () => {
    it('puts each node one column after the nodes that lead to it, and draws loops back underneath', () => {
        const layout = layoutFlow(
            ['a', 'b', 'c', 'd'].map((id) => ({ id, width: 100, height: 40 })),
            [
                { id: 'ab', from: 'a', to: 'b' },
                { id: 'bc', from: 'b', to: 'c' },
                { id: 'ad', from: 'a', to: 'd' },
                { id: 'dc', from: 'd', to: 'c' },
                { id: 'cb', from: 'c', to: 'b' }
            ]
        );
        const column = (id: string) => layout.nodes.get(id)!.column;

        expect([column('a'), column('b'), column('d'), column('c')]).toEqual([0, 1, 1, 2]);
        expect(layout.edges.find((edge) => edge.id === 'cb')!.back).toBe(true);
        expect(layout.edges.filter((edge) => edge.back).length).toBe(1);
        expect(layout.height).toBeGreaterThan(Math.max(...[...layout.nodes.values()].map((node) => node.y + node.height)));
        // nodes of a column do not overlap
        const b = layout.nodes.get('b')!;
        const d = layout.nodes.get('d')!;
        expect(Math.abs(b.y - d.y)).toBeGreaterThanOrEqual(40);
    });

    it('routes an arrow that skips columns between the nodes, and leaves no waypoints behind', () => {
        const layout = layoutFlow(
            ['a', 'b', 'c', 'd'].map((id) => ({ id, width: 100, height: 40 })),
            [
                { id: 'ab', from: 'a', to: 'b' },
                { id: 'bc', from: 'b', to: 'c' },
                { id: 'cd', from: 'c', to: 'd' },
                { id: 'ad', from: 'a', to: 'd' }
            ]
        );

        expect([...layout.nodes.keys()].sort()).toEqual(['a', 'b', 'c', 'd']);
        // a curve through each waypoint: one from a, then two through the columns of b and c
        expect(layout.edges.find((edge) => edge.id === 'ad')!.path.match(/C /g)!.length).toBe(3);
    });

    it('lays out a whole process with every node placed', () => {
        const section = processOutline(fixture('purchase-request.bpmn')).sections[0];
        const layout = layoutFlow(
            section.nodes.map((node) => ({ id: node.id, width: 200, height: 100 })),
            section.edges
        );

        expect(layout.nodes.size).toBe(section.nodes.length);
        expect(layout.edges.length).toBe(section.edges.length);
        expect(layout.edges.filter((edge) => edge.back).map((edge) => edge.id)).toEqual(['backToReview']);
        expect(layout.width).toBeGreaterThan(200);
    });

    it('takes its gaps from the options', () => {
        const nodes = ['a', 'b'].map((id) => ({ id, width: 100, height: 40 }));
        const edges = [{ id: 'ab', from: 'a', to: 'b' }];

        expect(layoutFlow(nodes, edges, { columnGap: 200 }).width - layoutFlow(nodes, edges).width).toBe(110);
    });
});
