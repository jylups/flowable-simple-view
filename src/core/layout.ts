/**
 * A small left-to-right layered layout for the process box view: each node
 * goes one column after the latest node that leads to it, loops are drawn as
 * arrows back underneath, and each column's nodes are ordered to keep arrows
 * short.
 */

export interface LayoutNodeInput {
    id: string;
    width: number;
    height: number;
}

export interface LayoutEdgeInput {
    id: string;
    from: string;
    to: string;
}

export interface PlacedNode {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    column: number;
}

export interface PlacedEdge {
    id: string;
    /** An SVG path from the source to the target. */
    path: string;
    /** Where the label goes. */
    labelX: number;
    labelY: number;
    /** The arrow goes back to an earlier column (a loop). */
    back: boolean;
}

export interface FlowLayout {
    nodes: Map<string, PlacedNode>;
    edges: PlacedEdge[];
    width: number;
    height: number;
}

export interface FlowLayoutOptions {
    columnGap: number;
    rowGap: number;
    margin: number;
    /** How far below the nodes each loop arrow runs. */
    loopGap: number;
}

/** The height a waypoint takes in its column. */
const WAYPOINT_HEIGHT = 12;

const DEFAULTS: FlowLayoutOptions = { columnGap: 90, rowGap: 36, margin: 24, loopGap: 28 };

export function layoutFlow(nodes: LayoutNodeInput[], edges: LayoutEdgeInput[], options: Partial<FlowLayoutOptions> = {}): FlowLayout {
    const settings = { ...DEFAULTS, ...options };
    const ids = new Set(nodes.map((node) => node.id));
    const links = edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to) && edge.from !== edge.to);
    const outgoing = new Map<string, LayoutEdgeInput[]>(nodes.map((node) => [node.id, []]));
    const incomingCount = new Map<string, number>(nodes.map((node) => [node.id, 0]));

    links.forEach((edge) => {
        outgoing.get(edge.from)!.push(edge);
        incomingCount.set(edge.to, incomingCount.get(edge.to)! + 1);
    });

    // depth-first from the nodes nothing leads to (in model order), then from any node left: an arrow to a node on the path is a loop
    const back = new Set<string>();
    const discovered = new Map<string, number>();
    const onPath = new Set<string>();

    const visit = (id: string) => {
        discovered.set(id, discovered.size);
        onPath.add(id);
        outgoing.get(id)!.forEach((edge) => {
            if (onPath.has(edge.to)) {
                back.add(edge.id);
            } else if (!discovered.has(edge.to)) {
                visit(edge.to);
            }
        });
        onPath.delete(id);
    };

    nodes.filter((node) => incomingCount.get(node.id) === 0).forEach((node) => discovered.has(node.id) || visit(node.id));
    nodes.forEach((node) => discovered.has(node.id) || visit(node.id));

    // column: the longest path of forward arrows that leads to the node
    const forward = links.filter((edge) => !back.has(edge.id));
    const column = new Map<string, number>(nodes.map((node) => [node.id, 0]));
    const pending = new Map<string, number>(nodes.map((node) => [node.id, 0]));

    forward.forEach((edge) => pending.set(edge.to, pending.get(edge.to)! + 1));

    const queue = nodes.filter((node) => pending.get(node.id) === 0).map((node) => node.id);

    while (queue.length) {
        const id = queue.shift()!;

        forward
            .filter((edge) => edge.from === id)
            .forEach((edge) => {
                column.set(edge.to, Math.max(column.get(edge.to)!, column.get(id)! + 1));
                pending.set(edge.to, pending.get(edge.to)! - 1);

                if (pending.get(edge.to) === 0) {
                    queue.push(edge.to);
                }
            });
    }

    const columnCount = Math.max(0, ...column.values()) + 1;
    const columns: string[][] = Array.from({ length: columnCount }, () => []);

    [...nodes].sort((a, b) => discovered.get(a.id)! - discovered.get(b.id)!).forEach((node) => columns[column.get(node.id)!].push(node.id));

    // an arrow that skips columns gets a waypoint in each column it crosses, so that it passes between the nodes
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const waypoints = new Map<string, string[]>();
    const steps: LayoutEdgeInput[] = [];

    forward.forEach((edge) => {
        const from = column.get(edge.from)!;
        const span = column.get(edge.to)! - from;

        if (span <= 1) {
            steps.push(edge);
            return;
        }

        const ids = Array.from({ length: span - 1 }, (_, i) => `${edge.id}~${i}`);

        ids.forEach((id, i) => {
            byId.set(id, { id, width: 1, height: WAYPOINT_HEIGHT });
            columns[from + 1 + i].push(id);
        });
        [edge.from, ...ids, edge.to].slice(1).forEach((to, i, rest) => steps.push({ id: `${edge.id}#${i}`, from: i === 0 ? edge.from : rest[i - 1], to }));
        waypoints.set(edge.id, ids);
    });

    // order each column by where its neighbours sit (a few sweeps left to right and back)
    const position = new Map<string, number>();
    const index = () => columns.forEach((ids) => ids.forEach((id, i) => position.set(id, i)));
    const neighbours = (id: string, before: boolean) => steps.filter((edge) => (before ? edge.to === id : edge.from === id)).map((edge) => (before ? edge.from : edge.to));
    const sortColumn = (ids: string[], before: boolean) => {
        const weight = new Map(
            ids.map((id) => {
                const near = neighbours(id, before).map((other) => position.get(other)!);
                return [id, near.length ? near.reduce((sum, value) => sum + value, 0) / near.length : position.get(id)!];
            })
        );
        ids.sort((a, b) => weight.get(a)! - weight.get(b)! || position.get(a)! - position.get(b)!);
    };

    index();
    for (let sweep = 0; sweep < 4; sweep++) {
        for (let c = 1; c < columnCount; c++) {
            sortColumn(columns[c], true);
            index();
        }
        for (let c = columnCount - 2; c >= 0; c--) {
            sortColumn(columns[c], false);
            index();
        }
    }

    // place the columns left to right, each centred on the tallest
    const columnWidth = columns.map((ids) => Math.max(0, ...ids.map((id) => byId.get(id)!.width)));
    const columnHeight = columns.map((ids) => ids.reduce((sum, id) => sum + byId.get(id)!.height, 0) + Math.max(0, ids.length - 1) * settings.rowGap);
    const tallest = Math.max(0, ...columnHeight);
    const placed = new Map<string, PlacedNode>();
    const columnLeft: number[] = [];
    let x = settings.margin;

    columns.forEach((ids, c) => {
        columnLeft[c] = x;
        let y = settings.margin + (tallest - columnHeight[c]) / 2;

        ids.forEach((id) => {
            const node = byId.get(id)!;

            placed.set(id, { id, x: x + (columnWidth[c] - node.width) / 2, y, width: node.width, height: node.height, column: c });
            y += node.height + settings.rowGap;
        });
        x += columnWidth[c] + settings.columnGap;
    });

    const bottom = settings.margin + tallest;
    let loops = 0;

    const placedEdges = links.map((edge): PlacedEdge => {
        const source = placed.get(edge.from)!;
        const target = placed.get(edge.to)!;

        if (back.has(edge.id) || target.column <= source.column) {
            // a loop runs underneath, back to its target
            const sx = source.x + source.width / 2;
            const sy = source.y + source.height;
            const ex = target.x + target.width / 2;
            const ey = target.y + target.height;
            const below = bottom + settings.loopGap * ++loops;

            return { id: edge.id, path: `M ${sx} ${sy} C ${sx} ${below}, ${ex} ${below}, ${ex} ${ey}`, labelX: (sx + ex) / 2, labelY: below - settings.loopGap / 4, back: true };
        }

        // from the source's right side, through the waypoints, to the target's left side
        const points = [
            { x: source.x + source.width, y: source.y + source.height / 2 },
            ...(waypoints.get(edge.id) || []).map((id) => {
                const point = placed.get(id)!;
                return { x: point.x, y: point.y + point.height / 2 };
            }),
            { x: target.x, y: target.y + target.height / 2 }
        ];
        const path = points
            .slice(1)
            .map((point, i) => {
                const start = points[i];
                const bend = Math.max(20, (point.x - start.x) / 2);
                return `C ${start.x + bend} ${start.y}, ${point.x - bend} ${point.y}, ${point.x} ${point.y}`;
            })
            .join(' ');

        // the label sits in the gap after the source, on the arrow's first curve
        const gapEnd = columnLeft[source.column + 1] ?? points[1].x;
        const labelX = (points[0].x + Math.min(gapEnd, points[1].x)) / 2;
        const t = Math.min(1, Math.max(0, (labelX - points[0].x) / (points[1].x - points[0].x || 1)));
        const labelY = points[0].y + (points[1].y - points[0].y) * (3 * t * t - 2 * t * t * t);

        return { id: edge.id, path: `M ${points[0].x} ${points[0].y} ${path}`, labelX, labelY, back: false };
    });

    waypoints.forEach((ids) => ids.forEach((id) => placed.delete(id)));

    return {
        nodes: placed,
        edges: placedEdges,
        width: Math.max(settings.margin * 2, x - settings.columnGap + settings.margin),
        height: bottom + settings.margin + settings.loopGap * loops
    };
}
