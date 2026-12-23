// The drawings: a saved copy that is shown at once, and the database for everything added since.
// The database is reached through its plain web address, so no library has to be downloaded.

const PROJECT = 'happy-garden-13531';
// This key only names the project. What visitors may do is decided by firestore.rules.
const KEY = 'AIzaSyD9n7tntYINGMt6MzzIiGDsKOGwPxXFolE';

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const emulator = local && new URLSearchParams(location.search).get('emulator');
const HOST = emulator ? `http://${emulator}` : 'https://firestore.googleapis.com';
const DOCUMENTS = `projects/${PROJECT}/databases/(default)/documents`;

/** A drawing gives way when this many people hid it, unless even more people liked it. */
const ENOUGH = 3;

async function ask(method, body) {
    const response = await fetch(`${HOST}/v1/${DOCUMENTS}:${method}?key=${KEY}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
    });
    if (!response.ok) throw new Error(`The garden's database answered ${response.status}`);
    return response.json();
}

const number = (field) => Number(field?.integerValue ?? field?.doubleValue ?? 0);

function drawingOf({ name, fields = {}, createTime }) {
    return {
        id: name.split('/').pop(),
        kind: fields.category?.stringValue ?? 'flower',
        date: fields.timestamp?.stringValue ?? createTime,
        image: fields.imageData?.stringValue,
        hearts: number(fields.reactions),
        flags: number(fields.flags)
    };
}

const read = async (query) =>
    (await ask('runQuery', { structuredQuery: { from: [{ collectionId: 'drawings' }], ...query } })).filter((row) => row.document).map((row) => drawingOf(row.document));

export const isGone = (drawing) => drawing.flags >= ENOUGH && drawing.flags > drawing.hearts;

export async function savedWall() {
    const response = await fetch('garden.json');
    if (!response.ok) return { until: '', drawings: [] };
    return response.json();
}

/** Everything drawn after the saved copy was made. */
export function newerThan(date) {
    return read({
        where: { fieldFilter: { field: { fieldPath: 'timestamp' }, op: 'GREATER_THAN', value: { stringValue: date } } },
        orderBy: [{ field: { fieldPath: 'timestamp' }, direction: 'DESCENDING' }],
        limit: 200
    });
}

/** Hearts and flags of every drawing, without the pictures. */
export function counts() {
    return read({ select: { fields: [{ fieldPath: 'reactions' }, { fieldPath: 'flags' }] } });
}

export async function plant({ kind, image }) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(20)), (n) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz012345'[n % 58]).join('');
    const date = new Date().toISOString();
    const name = `${DOCUMENTS}/drawings/${id}`;
    await ask('commit', {
        writes: [{
            update: { name, fields: { category: { stringValue: kind }, imageData: { stringValue: image }, reactions: { integerValue: '0' }, timestamp: { stringValue: date } } },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false }
        }]
    });
    return { id, kind, image, date, hearts: 0, flags: 0 };
}

const addOne = (id, fieldPath) =>
    ask('commit', { writes: [{ transform: { document: `${DOCUMENTS}/drawings/${id}`, fieldTransforms: [{ fieldPath, increment: { integerValue: '1' } }] } }] });

export const like = (id) => addOne(id, 'reactions');
export const flag = (id) => addOne(id, 'flags');
