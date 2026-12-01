/**
 * The parts both views share: the plain-words helpers, the flow layout and
 * the outline types.
 */

export { humanize, plainName, plainCondition, personaOf, screenOf } from './core/outline.js';
export type { OutlineBox, FlowNode, FlowEdge, FlowSection, ProcessOutline, CaseItem, CaseOutline } from './core/outline.js';
export { layoutFlow } from './core/layout.js';
export type { LayoutNodeInput, LayoutEdgeInput, PlacedNode, PlacedEdge, FlowLayout, FlowLayoutOptions } from './core/layout.js';
