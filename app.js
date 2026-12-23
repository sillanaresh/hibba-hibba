import { cutout } from './cutout.js';
import { createPad } from './pad.js';
import { createScene } from './scene.js';
import * as wall from './wall.js';

const $ = (selector) => document.querySelector(selector);
const KINDS = ['flower', 'cat', 'dog', 'duck', 'fish'];
const HINTS = {
    flower: 'It grows in the meadow.',
    cat: 'It sits on the lawn.',
    dog: 'It sits on the lawn.',
    duck: 'It floats on the pond.',
    fish: 'It swims in the pond.'
};

/** What this device has done: the drawings it liked, hid and made. */
const memory = {
    get(key) { try { return JSON.parse(localStorage.getItem(`garden:${key}`)) ?? []; } catch { return []; } },
    add(key, value) { try { localStorage.setItem(`garden:${key}`, JSON.stringify([...new Set([...this.get(key), value])])); } catch { /* A private window forgets, which is fine. */ } }
};
const liked = (id) => memory.get('liked').includes(id) || localStorage.getItem(`reacted_${id}`) === 'true';

const drawings = new Map();
const scene = createScene($('#garden'), open);

function show() {
    const hidden = new Set(memory.get('hidden'));
    const seen = new Set();
    const list = [...drawings.values()]
        .filter((d) => KINDS.includes(d.kind) && d.image?.startsWith('data:image/') && !hidden.has(d.id) && !wall.isGone(d))
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        // The old page saved a drawing twice when its button was pressed twice.
        .filter((d) => !seen.has(d.image) && seen.add(d.image));
    scene.show(list);
    $('#count').textContent = `${list.length} drawings so far.`;
    return list;
}

const keep = (list) => { for (const d of list) drawings.set(d.id, { hearts: 0, flags: 0, ...drawings.get(d.id), ...d }); };

async function start() {
    let until = '';
    try {
        const saved = await wall.savedWall();
        keep(saved.drawings);
        until = saved.until;
        show();
        icons();
    } catch { /* The database still has everything. */ }
    openFromAddress();
    const [newer, counted] = await Promise.allSettled([wall.newerThan(until), wall.counts()]);
    if (newer.status === 'fulfilled') keep(newer.value);
    if (counted.status === 'fulfilled') for (const { id, hearts, flags } of counted.value) if (drawings.has(id)) Object.assign(drawings.get(id), { hearts, flags });
    if (newer.status === 'rejected' && !drawings.size) $('#count').textContent = 'The garden could not be opened. Check your connection and try again.';
    show();
    openFromAddress();
}

// ---------------------------------------------------------------- One drawing

const card = $('#card');
let current = null;

async function open(id) {
    const drawing = drawings.get(id);
    if (!drawing) return;
    current = drawing;
    const date = new Date(drawing.date);
    $('#card-title').textContent = `A ${drawing.kind}`;
    $('#card-date').textContent = Number.isNaN(date.getTime()) ? '' : `Drawn on ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    hearts();
    $('#picture').replaceChildren();
    if (!card.open) card.showModal();
    history.replaceState(null, '', `#${id}`);
    const { canvas } = await cutout(drawing.image, 640);
    if (current === drawing) $('#picture').replaceChildren(canvas);
}

function hearts() {
    const mine = liked(current.id);
    $('#heart').setAttribute('aria-pressed', String(mine));
    $('#heart-count').textContent = current.hearts || '';
    $('#heart').setAttribute('aria-label', `${mine ? 'You like this' : 'Like this drawing'}. ${current.hearts} so far.`);
}

function openFromAddress() {
    const id = location.hash.slice(1);
    if (id && drawings.has(id) && current?.id !== id) { scene.goTo(id); open(id); }
}

card.addEventListener('close', () => { current = null; history.replaceState(null, '', location.pathname + location.search); });

$('#heart').addEventListener('click', async () => {
    const drawing = current;
    if (liked(drawing.id)) return;
    memory.add('liked', drawing.id);
    drawing.hearts++;
    hearts();
    $('#heart').classList.add('is-beating');
    setTimeout(() => $('#heart').classList.remove('is-beating'), 500);
    wall.like(drawing.id).catch(() => {});
});

$('#save').addEventListener('click', async () => {
    const { canvas } = await cutout(current.image, 900);
    canvas.toBlob((blob) => {
        const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `garden-${current?.kind ?? 'drawing'}.png` });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    });
});

$('#share').addEventListener('click', async () => {
    const url = location.href;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return navigator.share({ title: `A ${current.kind} in Fun Garden`, url }).catch(() => {});
    const said = await navigator.clipboard.writeText(url).then(() => 'Link copied', () => 'Copy the address above');
    $('#share').textContent = said;
    setTimeout(() => { $('#share').textContent = 'Share'; }, 1800);
});

$('#hide').addEventListener('click', () => {
    const { id } = current;
    memory.add('hidden', id);
    card.close();
    show();
    tell('Hidden. You will not see it again.');
    wall.flag(id).catch(() => {});
});

// ---------------------------------------------------------------- Drawing

const studio = $('#studio');
const pad = createPad($('#pad'));
let kind = '';

/** The five choices wear a drawing from the garden instead of an icon. */
async function icons() {
    for (const button of document.querySelectorAll('#kinds [data-kind]')) {
        const id = button.dataset.face;
        const drawing = drawings.get(id) ?? [...drawings.values()].find((d) => d.kind === button.dataset.kind);
        if (!drawing) continue;
        const { canvas } = await cutout(drawing.image, 200);
        button.querySelector('.face').replaceChildren(canvas);
    }
}

function choose(next) {
    kind = next;
    for (const button of document.querySelectorAll('#kinds [data-kind]')) button.setAttribute('aria-checked', String(button.dataset.kind === kind));
    $('#studio-title').textContent = `Draw a ${kind}`;
    $('#hint').textContent = HINTS[kind];
}

function draw(next) {
    choose(next ?? kind ?? 'flower');
    $('#problem').textContent = '';
    if (!studio.open) studio.showModal();
}

function tools() {
    const empty = pad.isEmpty;
    for (const id of ['undo', 'clear', 'plant']) $(`#${id}`).disabled = empty;
    $('#empty').hidden = !empty;
}
pad.onChange = tools;
tools();

document.querySelectorAll('[data-draw]').forEach((button) => button.addEventListener('click', () => draw(button.dataset.kind ?? (kind || 'flower'))));
$('#kinds').addEventListener('click', (event) => { const button = event.target.closest('[data-kind]'); if (button) choose(button.dataset.kind); });
$('#colors').addEventListener('change', (event) => { pad.color = event.target.value; });
$('#sizes').addEventListener('change', (event) => { pad.size = Number(event.target.value); });
$('#undo').addEventListener('click', () => pad.undo());
$('#clear').addEventListener('click', () => pad.clear());

$('#plant').addEventListener('click', async () => {
    const button = $('#plant');
    if (pad.isEmpty || button.getAttribute('aria-busy') === 'true') return;
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Planting…';
    $('#problem').textContent = '';
    try {
        const drawing = await wall.plant({ kind, image: pad.export() });
        keep([drawing]);
        studio.close();
        pad.clear();
        show();
        requestAnimationFrame(() => { petals(scene.goTo(drawing.id, true)); });
        tell('Your drawing is in the garden.');
    } catch {
        $('#problem').textContent = 'It could not be planted. Your drawing is still here, so check your connection and try again.';
    } finally {
        button.removeAttribute('aria-busy');
        button.textContent = 'Put it in the garden';
    }
});

function petals(node) {
    if (!node || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const burst = Object.assign(document.createElement('span'), { className: 'petals' });
    for (let i = 0; i < 14; i++) {
        const petal = document.createElement('i');
        const angle = (i / 14) * Math.PI * 2;
        petal.style.setProperty('--x', `${Math.cos(angle) * (60 + (i % 3) * 26)}px`);
        petal.style.setProperty('--y', `${Math.sin(angle) * (54 + (i % 3) * 22) - 30}px`);
        petal.style.setProperty('--c', `var(--petal-${i % 4})`);
        burst.append(petal);
    }
    node.append(burst);
    setTimeout(() => burst.remove(), 2600);
}

// ---------------------------------------------------------------- The rest

let telling = 0;
function tell(words) {
    $('#tell').textContent = words;
    $('#tell').classList.add('is-on');
    clearTimeout(telling);
    telling = setTimeout(() => $('#tell').classList.remove('is-on'), 3200);
}

for (const dialog of [card, studio]) {
    dialog.addEventListener('click', (event) => { if (event.target === dialog || event.target.closest('[data-close]')) dialog.close(); });
}

const light = $('#light');
function setNight(night) {
    document.documentElement.dataset.time = night ? 'night' : 'day';
    light.setAttribute('aria-pressed', String(night));
    light.setAttribute('aria-label', night ? 'Make it day' : 'Make it night');
}
setNight(document.documentElement.dataset.time === 'night');
light.addEventListener('click', () => {
    const night = document.documentElement.dataset.time !== 'night';
    setNight(night);
    try { localStorage.setItem('garden:time', night ? 'night' : 'day'); } catch { /* Only for this visit then. */ }
});

let breeze;
$('#sound').addEventListener('click', () => {
    breeze ??= Object.assign(new Audio('assets/breeze.mp3'), { loop: true, volume: 0.35 });
    const on = breeze.paused;
    if (on) breeze.play().catch(() => {}); else breeze.pause();
    $('#sound').setAttribute('aria-pressed', String(on));
    $('#sound').setAttribute('aria-label', on ? 'Turn the breeze off' : 'Turn the breeze on');
});

// The button follows once the one in the sky is out of sight.
new IntersectionObserver(([entry]) => $('.floating').classList.toggle('is-on', !entry.isIntersecting)).observe($('.welcome [data-draw]'));

window.addEventListener('hashchange', openFromAddress);
start();
