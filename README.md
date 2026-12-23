# Fun Garden

Draw a flower, a cat, a dog, a duck or a fish, and it joins a paper garden that everyone shares. There is no account.

It is live at [garden.nareshsilla.com](https://garden.nareshsilla.com).

## How it works

- Every drawing becomes a paper cut-out with a white edge. `cutout.js` makes it on the visitor's device from the lines alone.
- Flowers grow in the meadow, cats and dogs sit on the lawn, ducks float on the pond, and fish swim below. `scene.js` lays the garden out and adds rows as it fills up. A drawing always keeps its own tilt and pace.
- The sun is a button that turns day into night. After seven in the evening the garden starts at night.
- `pad.js` is the drawing paper. It remembers lines, so undo is exact.
- `wall.js` talks to the database (Firestore) through its web address, so there is no library to download and no build step.
- `garden.json` is a saved copy of the garden that the page shows at once. Anything drawn after it was saved comes from the database.

## Run it

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. This shows the real garden, so anything you plant is really planted. To try things safely, run the Firestore emulator and add its address:

```bash
npx firebase-tools emulators:start --only firestore --project happy-garden-13531
# then open http://localhost:8000/?emulator=localhost:8080
```

## Look after it

**Deploy the rules.** `firestore.rules` decides what visitors may do: look, add one valid drawing, add one heart, or ask to hide a drawing. Nobody can change or delete a drawing from the page. A change to the file does nothing until it is deployed:

```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project happy-garden-13531
```

**Hide a drawing.** A visitor who presses Hide never sees that drawing again. When three people have hidden it, and more people hid it than liked it, it disappears for everyone. To hide one yourself, add its id to `hidden.json` (the id is the part after `#` in its address) and save the garden again.

**Delete a drawing.** Do this in the [Firebase console](https://console.firebase.google.com/project/happy-garden-13531/firestore), in the `drawings` collection.

**Save the garden again** now and then, so the first visit stays fast:

```bash
uv run --with pillow scripts/snapshot.py
```

It only reads from the database.
