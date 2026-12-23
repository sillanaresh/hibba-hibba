// Turns a drawing into a paper cut-out: the lines, white paper behind them, and a white edge around them.

const EDGE = 0.032;
export const PAD = 0.1;

const images = new Map();
function load(source) {
    if (!images.has(source)) {
        images.set(source, new Promise((done, fail) => {
            const image = new Image();
            image.onload = () => done(image);
            image.onerror = fail;
            image.src = source;
        }));
    }
    return images.get(source);
}

function sheet(size) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    return [canvas, canvas.getContext('2d', { willReadFrequently: true })];
}

/**
 * Gives back the canvas with the cut-out, and the box the drawing fills in it (0 to 1).
 * `size` is the side of the drawing in pixels. The canvas is a little larger, for the edge and the shadow.
 */
export async function cutout(source, size) {
    const image = await load(source);
    const pad = Math.round(size * PAD);
    const full = size + pad * 2;

    // The paper is the drawing itself, printed many times around a small circle.
    const [paper, ink] = sheet(full);
    const reach = size * EDGE;
    for (let ring = 1; ring >= 0.4; ring -= 0.5) {
        for (let i = 0; i < 20; i++) {
            const angle = (i / 20) * Math.PI * 2;
            ink.drawImage(image, pad + Math.cos(angle) * reach * ring, pad + Math.sin(angle) * reach * ring, size, size);
        }
    }

    // Whatever can't be reached from outside is inside the drawing, so it is paper too.
    const pixels = ink.getImageData(0, 0, full, full);
    const data = pixels.data;
    const outside = new Uint8Array(full * full);
    const stack = [0];
    outside[0] = 1;
    while (stack.length) {
        const at = stack.pop();
        const x = at % full;
        const go = (to) => { if (!outside[to] && data[to * 4 + 3] < 110) { outside[to] = 1; stack.push(to); } };
        if (x > 0) go(at - 1);
        if (x < full - 1) go(at + 1);
        if (at >= full) go(at - full);
        if (at < full * (full - 1)) go(at + full);
    }
    let left = full, right = 0, top = full, bottom = 0;
    for (let at = 0; at < outside.length; at++) {
        if (outside[at]) { data[at * 4] = data[at * 4 + 1] = data[at * 4 + 2] = 255; if (data[at * 4 + 3] < 12) data[at * 4 + 3] = 0; continue; }
        data[at * 4] = data[at * 4 + 1] = data[at * 4 + 2] = data[at * 4 + 3] = 255;
        const x = at % full;
        const y = (at / full) | 0;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
    }
    ink.putImageData(pixels, 0, 0);

    // Where the drawing touches the ground: the middle of its lowest part.
    let sum = 0, many = 0;
    for (let y = Math.max(Math.round(bottom - (bottom - top) * 0.07), 0); y <= bottom; y++) {
        for (let x = left; x <= right; x++) if (!outside[y * full + x]) { sum += x; many++; }
    }

    const [result, out] = sheet(full);
    out.shadowColor = 'rgba(38, 44, 52, 0.32)';
    out.shadowBlur = size * 0.03;
    out.shadowOffsetY = size * 0.014;
    out.drawImage(paper, 0, 0);
    out.shadowColor = 'transparent';
    out.drawImage(image, pad, pad, size, size);
    if (left > right) { left = top = 0; right = bottom = full; }
    return { canvas: result, box: { x: left / full, y: top / full, w: (right - left) / full, h: (bottom - top) / full, foot: many ? sum / many / full : 0.5 } };
}
