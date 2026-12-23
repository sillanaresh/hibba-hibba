// The drawing pad. It remembers lines instead of pixels, so undo is exact and lines are smooth.

const SIDE = 400;
const RAINBOW = 'rainbow';

export function createPad(canvas) {
    canvas.width = canvas.height = SIDE;
    const pen = canvas.getContext('2d');
    let lines = [];
    let line = null;
    let color = '#25283d';
    let size = 12;
    let changed = () => {};

    const point = (event) => {
        const box = canvas.getBoundingClientRect();
        return [((event.clientX - box.left) / box.width) * SIDE, ((event.clientY - box.top) / box.height) * SIDE];
    };

    /** Draws one line from its `from`th point on, through the middles between the points. */
    function trace({ color, size, points, erase }, from = 0) {
        pen.lineCap = pen.lineJoin = 'round';
        pen.lineWidth = size;
        pen.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
        const middle = (i) => [(points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2];
        if (points.length < 3) {
            pen.strokeStyle = color === RAINBOW ? 'hsl(0 85% 60%)' : color;
            pen.beginPath();
            pen.moveTo(...points[0]);
            pen.lineTo(...(points[1] ?? [points[0][0] + 0.01, points[0][1]]));
            pen.stroke();
            return;
        }
        for (let i = Math.max(from, 0); i < points.length - 1; i++) {
            pen.strokeStyle = color === RAINBOW ? `hsl(${(i * 7) % 360} 85% 60%)` : color;
            pen.beginPath();
            pen.moveTo(...(i ? middle(i - 1) : points[0]));
            if (i === points.length - 2) pen.lineTo(...points[i + 1]);
            else pen.quadraticCurveTo(...points[i], ...middle(i));
            pen.stroke();
        }
    }

    function redraw() {
        pen.clearRect(0, 0, SIDE, SIDE);
        lines.forEach((l) => trace(l));
        changed();
    }

    canvas.addEventListener('pointerdown', (event) => {
        if (line || event.button > 0) return;
        event.preventDefault();
        canvas.setPointerCapture(event.pointerId);
        line = { color, size: color === 'eraser' ? size * 2 : size, erase: color === 'eraser', points: [point(event)], pointer: event.pointerId };
        lines.push(line);
        trace(line);
        changed();
    });
    canvas.addEventListener('pointermove', (event) => {
        if (event.pointerId !== line?.pointer) return;
        const from = line.points.length - 2;
        // The browser joins fast movements into one event. This takes them apart again.
        for (const step of event.getCoalescedEvents?.().length ? event.getCoalescedEvents() : [event]) {
            const next = point(step);
            const last = line.points[line.points.length - 1];
            if (Math.hypot(next[0] - last[0], next[1] - last[1]) > 1.2) line.points.push(next);
        }
        trace(line, from);
    });
    const lift = (event) => { if (event.pointerId === line?.pointer) { line = null; changed(); } };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);

    return {
        set color(next) { color = next; },
        set size(next) { size = next; },
        set onChange(next) { changed = next; },
        get isEmpty() { return !lines.some((l) => !l.erase); },
        undo() { lines.pop(); redraw(); },
        clear() { lines = []; redraw(); },
        /** The drawing as a PNG. A very full one is made smaller, because the database takes no large ones. */
        export() {
            const full = canvas.toDataURL('image/png');
            if (full.length < 300_000) return full;
            const small = document.createElement('canvas');
            small.width = small.height = SIDE / 2;
            const context = small.getContext('2d');
            context.imageSmoothingQuality = 'high';
            context.drawImage(canvas, 0, 0, SIDE / 2, SIDE / 2);
            return small.toDataURL('image/png');
        }
    };
}
