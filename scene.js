// Lays the garden out: flowers in the meadow, cats and dogs on the lawn, ducks on the pond, fish below.
// Each row is a strip of cut paper with drawings behind or on it. Rows are added as the garden grows.

import { cutout, PAD } from './cutout.js';

/** The same id always gives the same numbers, so a drawing keeps its place, its tilt and its pace. */
function dice(id) {
    let seed = 2166136261;
    for (const c of id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
    return () => {
        seed = Math.imul(seed ^ (seed >>> 15), 2246822519);
        seed = Math.imul(seed ^ (seed >>> 13), 3266489917);
        return ((seed ^= seed >>> 16) >>> 0) / 4294967296;
    };
}

const SVG = 'http://www.w3.org/2000/svg';
const el = (tag, className) => Object.assign(document.createElement(tag), { className });

/** Every strip reaches far below its row, so there is never a gap before the next one covers it. */
const DEEP = 300;

/** One strip of paper. Its upper edge is a soft hill, or a row of waves. */
function strip(kind, index, color, width) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${DEEP}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('strip', `strip-${kind}`);
    svg.style.height = `${DEEP}px`;
    const path = document.createElementNS(SVG, 'path');
    let d;
    if (kind === 'wave') {
        const step = width < 700 ? 46 : 64;
        d = `M${-step - (index % 2) * step * 0.5} 14`;
        for (let x = -step * 2; x < width + step; x += step) d += `q${step / 2} 18 ${step} 0`;
    } else {
        const roll = dice(`${kind}${index}`);
        const [a, b, c] = [roll() * 6, roll() * 6, roll() * 6];
        const y = (x) => 30 + Math.sin(x / 190 + a) * 11 + Math.sin(x / 83 + b) * 3 + Math.sin(x / 420 + c) * 9;
        d = `M-10 ${y(-10)}`;
        for (let x = 0; x <= width + 20; x += 20) d += `L${x} ${y(x).toFixed(1)}`;
    }
    path.setAttribute('d', `${d}V${DEEP}H-60Z`);
    path.style.fill = color;
    svg.append(path);
    return svg;
}

const mix = (name, i, count) => `color-mix(in oklab, var(--${name}-b) ${count < 2 ? 50 : Math.round((i / (count - 1)) * 100)}%, var(--${name}-a))`;

/** How the drawings of each part of the garden are set out. */
const PARTS = {
    flower: { slot: [106, 150], size: [106, 146] },
    pet: { slot: [116, 170], size: [116, 156] },
    duck: { slot: [122, 176], size: [116, 146] },
    fish: { slot: [124, 178], size: [118, 148] }
};

const LEAF = 'M0 0C6-14 22-18 34-12 26 0 12 6 0 0Z';

function stem(roll, height) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', `-40 0 80 ${height}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('stem');
    svg.style.height = `${height}px`;
    const bend = (roll() - 0.5) * 16;
    const at = height * (0.42 + roll() * 0.2);
    const side = roll() < 0.5 ? 1 : -1;
    svg.innerHTML = `<path d="M0 0Q${bend} ${height / 2} 0 ${height}" fill="none" stroke="var(--stem)" stroke-width="5" stroke-linecap="round"/>
        <g fill="var(--stem)"><path d="${LEAF}" transform="translate(${bend / 2} ${at}) scale(${side} 1)"/><path d="${LEAF}" transform="translate(${bend / 3} ${at + 22}) scale(${-side * 0.8} .8)"/></g>`;
    return svg;
}

export function createScene(root, onOpen) {
    const sections = Object.fromEntries(['meadow', 'lawn', 'pond', 'deep'].map((name) => [name, root.querySelector(`#${name}`)]));
    const nodes = new Map();
    let drawings = [];
    let width = 0;

    /** A drawing's button is made once. Its picture follows when the browser has a moment. */
    function nodeOf(drawing, size) {
        let node = nodes.get(drawing.id);
        if (!node) {
            node = el('button', `thing is-${drawing.kind}`);
            node.type = 'button';
            node.dataset.id = drawing.id;
            node.setAttribute('aria-label', `A ${drawing.kind}. Open it.`);
            node.addEventListener('click', () => onOpen(drawing.id));
            nodes.set(drawing.id, node);
        }
        node.style.setProperty('--size', `${size}px`);
        return node;
    }

    function place(drawings, kind, section, makeStrip) {
        const part = PARTS[kind];
        const small = width < 700;
        const slot = part.slot[small ? 0 : 1];
        const inner = Math.min(width, 1500);
        const per = Math.max(Math.floor((inner - 24) / slot), 2);
        const rows = Math.max(Math.ceil(drawings.length / per), 1);
        // Every row gets about as many as the others, so the last one is never nearly empty.
        let taken = 0;
        for (let r = 0; r < rows; r++) {
            const row = el('div', `row row-${kind}`);
            const list = drawings.slice(taken, (taken += Math.ceil((drawings.length - taken) / (rows - r))));
            const gap = (inner - 24) / Math.max(list.length, Math.ceil(per * 0.6));
            const from = (width - gap * list.length) / 2 + ((r % 2) - 0.5) * gap * 0.24;
            list.forEach((drawing, i) => {
                const roll = dice(drawing.id);
                const size = part.size[small ? 0 : 1] * (0.88 + roll() * 0.24);
                const node = nodeOf(drawing, size);
                node.replaceChildren(...Array.from(node.children).filter((child) => child.nodeName === 'CANVAS'));
                const edge = size / 2 + (kind === 'fish' ? 20 : 4);
                node.style.left = `${Math.min(Math.max(from + gap * (i + 0.5) + (roll() - 0.5) * gap * 0.16, edge), width - edge)}px`;
                node.style.setProperty('--tilt', `${((roll() - 0.5) * (kind === 'pet' ? 5 : 9)).toFixed(1)}deg`);
                node.style.setProperty('--pace', `${(5 + roll() * 4).toFixed(1)}s`);
                node.style.setProperty('--wait', `${(-roll() * 9).toFixed(1)}s`);
                node.style.setProperty('--rise', `${Math.round(roll() * (kind === 'flower' ? 26 : kind === 'fish' ? 34 : 8))}px`);
                if (kind === 'flower') node.prepend(stem(roll, 104));
                row.append(node);
            });
            row.append(makeStrip(r, rows));
            section.append(row);
        }
        return rows;
    }

    function layout() {
        width = root.clientWidth;
        const of = (...kinds) => drawings.filter((d) => kinds.includes(d.kind));
        for (const section of Object.values(sections)) section.querySelectorAll('.row').forEach((row) => row.remove());
        place(of('flower'), 'flower', sections.meadow, (i, n) => strip('hill', i, mix('meadow', i, n), width));
        place(of('cat', 'dog'), 'pet', sections.lawn, (i, n) => strip('hill', i + 40, mix('lawn', i, n), width));
        place(of('duck'), 'duck', sections.pond, (i, n) => strip('wave', i, mix('water', i, n), width));
        place(of('fish'), 'fish', sections.deep, () => '');
        dress();
    }

    // Cut the drawings out a few at a time, the ones in view first, so the page never stops.
    let cutting = 0;
    async function dress() {
        const turn = ++cutting;
        const scale = Math.min(devicePixelRatio || 1, 2);
        const waiting = drawings.filter((d) => !nodes.get(d.id)?.classList.contains('is-ready') && nodes.get(d.id)?.isConnected)
            .map((d) => ({ d, node: nodes.get(d.id), y: Math.abs(nodes.get(d.id).getBoundingClientRect().top - innerHeight * 0.4) }))
            .sort((a, b) => a.y - b.y);
        let since = performance.now();
        for (const { d, node } of waiting) {
            if (turn !== cutting) return;
            try {
                const { canvas, box } = await cutout(d.image, Math.round(Math.max(150 * scale, 200)));
                canvas.setAttribute('aria-hidden', 'true');
                node.append(canvas);
                // Where the drawing ends below, and the middle of what touches the ground, in parts of its size.
                const whole = 1 + PAD * 2;
                node.style.setProperty('--foot', ((1 - box.y - box.h) * whole - PAD).toFixed(3));
                node.style.setProperty('--middle', ((box.foot - 0.5) * whole).toFixed(3));
                node.style.setProperty('--tall', (box.h * whole).toFixed(3));
                node.classList.add('is-ready');
            } catch {
                node.remove();
            }
            if (performance.now() - since > 10) {
                await new Promise((go) => requestAnimationFrame(go));
                since = performance.now();
            }
        }
    }

    // What can't be seen does not move.
    const watch = new IntersectionObserver((entries) => {
        for (const entry of entries) entry.target.classList.toggle('is-seen', entry.isIntersecting);
    }, { rootMargin: '120px' });
    Object.values(sections).forEach((section) => watch.observe(section));

    let timer = 0;
    new ResizeObserver(() => {
        if (!drawings.length || Math.abs(root.clientWidth - width) < 2) return;
        clearTimeout(timer);
        timer = setTimeout(layout, 120);
    }).observe(root);

    return {
        show(next) {
            const had = new Set(drawings.map((d) => d.id));
            const same = next.length === had.size && next.every((d) => had.has(d.id));
            drawings = next;
            if (!same) layout();
        },
        /** Brings a drawing into view, and lets a new one grow. */
        goTo(id, grow = false) {
            const node = nodes.get(id);
            if (!node?.isConnected) return;
            const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
            node.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
            if (grow) node.classList.add('is-new');
            return node;
        },
        nodeFor: (id) => nodes.get(id)
    };
}
