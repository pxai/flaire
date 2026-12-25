/** The sample book the online demo opens: "The Lighthouse", with a few days of history. */

export const DEMO_ROOT = "/Demo";
export const BOOK_DIR = `${DEMO_ROOT}/The Lighthouse`;
export const FIRST_FILE = `${BOOK_DIR}/Chapters/chapter001.md`;

const CHAPTER_1_DRAFT = `# Chapter 1 — The Light

The storm had been building since noon. Mara Venn stood at the top of the stairs with an oil lamp in both hands.

She was afraid. If the light went out tonight, every ship between here and Harrow Point would be lost.

Below, the door banged once, then again.
`;

const CHAPTER_1 = `# Chapter 1 — The Light

The storm had been building since noon. Mara Venn stood at the top of the stairs with an oil lamp in both hands, and its flame shook with every gust that found the gaps in the old stone.

Her father had kept this light for thirty years and never once let it fail. He used to say the lamp could hear fear in a keeper's breathing. Mara held her breath and climbed.

The lens room smelled of paraffin and salt. She trimmed the wick, set the lamp in its cradle and watched the beam swing out across the water, white and steady, as if nothing in the world could put it out.

Below, the door banged once, then again. Somebody was down there, and they knew her name.
`;

const CHAPTER_2_DRAFT = `# Chapter 2 — The Stranger

The man at the door was soaked through. He said his name was Tobin Ashe and that his boat had gone onto the rocks below the point.

Mara let him in.
`;

const CHAPTER_2 = `# Chapter 2 — The Stranger

The man at the door was soaked through. Water ran from his coat in ropes and pooled on the flagstones while he looked past her, up the spiral of the stairs, at the turning light.

"You keep it," he said. It wasn't a question.

"My father keeps it."

"Your father's been dead since March." He said it gently, the way you'd tell someone their coat was torn. "I'm Tobin Ashe. My boat went onto the rocks below the point. I'd have drowned if your light hadn't shown me the gap."

Mara didn't move from the doorway. Nobody in Harrow Point knew about March. She had made sure of that.
`;

const CHAPTER_3 = `# Chapter 3 — The Log

Her father's logbook lived in the drawer under the lens-room desk, wrapped in oilcloth. Mara had not opened it since the funeral she never told anyone about.

The last entry was in his square, careful hand: *Wind north-east, rising. Lamp lit 18:40. A boat without lights off the point again. Third time this month.*

Underneath, in pencil, so faint she had to tilt the page to the lamp, someone had added a single line.

*Ashe knows.*

She read it four times. Then she heard the stranger's boots on the stairs, slow and patient, and she closed the book.
`;

const PROLOGUE = `# Prologue

Thirty years ago, on the night Keld Venn first lit the lamp at Harrow Point, a ship without a name went down beyond the rocks. Nobody in the village ever spoke of it. Nobody ever had to.
`;

const MARA_DRAFT = `# Mara Venn

## Role
The keeper's daughter. Protagonist.

## Desire
To keep the light burning.

## Notes
Twenty-six. Grew up in the lighthouse.
`;

const MARA = `# Mara Venn

## Role
The keeper's daughter, secretly keeping the light alone since her father died in March. Protagonist.

## Desire
To keep the light, and her father's death, a secret until the lighthouse board's inspection in spring.

## Conflict
The stranger knows what she has hidden, and seems to know why her father kept a log of boats without lights.

## Change
From guarding her father's secrets to uncovering them.

## Notes
Twenty-six. Grew up in the lighthouse. Counts the stairs when she's frightened (one hundred and twelve).
`;

const TOBIN = `# Tobin Ashe

## Role
The stranger from the wreck. Antagonist, or ally: the reader shouldn't be sure until chapter 9.

## Desire
To find what Keld Venn hid in the lighthouse thirty years ago.

## Conflict
He needs Mara's trust, and he is lying to her about almost everything.

## Notes
Speaks quietly. Never sits with his back to a window. Knows the tide tables by heart.
`;

const KELD = `# Keld Venn

## Role
Mara's father, the former keeper. Dead before the book begins; present through his logbook.

## Secret
He lit the lamp for the first time on the night the nameless ship sank, and kept a log of every unlit boat since.

## Notes
Square, careful handwriting. Said the lamp could "hear fear".
`;

const MAIN_PLOT = `# Main Plot

## Premise
A lighthouse keeper's daughter hides her father's death to keep the light, until a stranger washes up who knows her secret.

## Stakes
If the light fails, ships die. If the secret comes out, Mara loses the only home she has known.

## Beginning
The storm. Tobin arrives. The pencilled line in the log: *Ashe knows.*

## Middle
Mara and Tobin circle each other. Boats without lights keep coming. The village grows suspicious.

## End
The night of the inspection, the truth about the nameless ship, and a choice: keep the light, or let it go dark.
`;

const SUBPLOT = `# Subplot — The Unlit Boats

## Characters involved
Mara, Tobin, the harbourmaster.

## Conflict
Someone is running boats past the point without lights, and Keld logged every one.

## Resolution
The boats are tied to the ship that sank thirty years ago.
`;

const LIGHTHOUSE = `# The Lighthouse at Harrow Point

## Description
A white stone tower on a spit of rock, one hundred and twelve steps to the lens room. The keeper's cottage leans against its foot.

## Sensory details
Paraffin, salt, wet wool. The lens hums faintly when it turns. Wind finds every gap in the stone.

## Significance
Mara's home, her father's grave in all but name, and the only thing between the ships and the rocks.
`;

const VILLAGE = `# Harrow Point (the village)

## Description
Forty houses, a harbour, a chapel and a pub called The Lantern. Two miles along the coast road from the lighthouse.

## Sensory details
Peat smoke, gulls, nets drying on the harbour wall.

## Significance
Everyone here knew Keld. Nobody here knows he is dead.
`;

const OLD_OPENING = `# Old opening (cut)

It was a dark and stormy night, and Mara Venn had never been so afraid in all her life.

*Too familiar. Start with her hands on the lamp instead.*
`;

const CUT_SCENE = `# Cut scene — The boat

Mara rowed out at dawn to look at the wreck. The boat had no name on its bow and no lights anywhere, not even a lantern hook.

*Moved to chapter 5, or cut altogether?*
`;

const SUMMARY = `# The Lighthouse

A literary mystery. Mara Venn has kept the lighthouse at Harrow Point alone since her father died in March, telling no one. During a winter storm, a stranger, Tobin Ashe, washes up from a wreck below the point. He knows her father is dead, and her father's logbook seems to know him.

Tone: quiet, tense, coastal. Close third person on Mara.
`;

const DICTIONARY = `# Words the spell checker should accept in this book, one per line.
Ashe
Harrow
Keld
Tobin
Venn
`;

/** The book's task board (Tools → Tasks…). */
const TASKS = "{\n  \"version\": 1,\n  \"columns\": [\n    {\n      \"id\": \"col-todo\",\n      \"title\": \"Todo\",\n      \"cards\": [\n        {\n          \"id\": \"card-storm\",\n          \"title\": \"Rewrite the storm in chapter 4\",\n          \"description\": \"The storm should feel like it's looking for Mara. Slow the first page down; less weather, more sound.\",\n          \"checklist\": [\n            {\n              \"id\": \"item-1\",\n              \"text\": \"Reread chapter 3's ending\",\n              \"done\": true\n            },\n            {\n              \"id\": \"item-2\",\n              \"text\": \"List the sounds of the tower\",\n              \"done\": false\n            },\n            {\n              \"id\": \"item-3\",\n              \"text\": \"Draft the opening page\",\n              \"done\": false\n            }\n          ]\n        },\n        {\n          \"id\": \"card-keld\",\n          \"title\": \"Decide what Keld knows about the boats\",\n          \"description\": \"\",\n          \"checklist\": []\n        },\n        {\n          \"id\": \"card-map\",\n          \"title\": \"Sketch a map of Harrow Point\",\n          \"description\": \"Where the rocks are, where the boats come in, how far the light reaches.\",\n          \"checklist\": []\n        }\n      ]\n    },\n    {\n      \"id\": \"col-doing\",\n      \"title\": \"Doing\",\n      \"cards\": [\n        {\n          \"id\": \"card-log\",\n          \"title\": \"Chapter 3 — The Log\",\n          \"description\": \"Who wrote “Ashe knows” in the logbook? Leave it open, but plant two clues.\",\n          \"checklist\": [\n            {\n              \"id\": \"item-4\",\n              \"text\": \"First clue: the pencil\",\n              \"done\": true\n            },\n            {\n              \"id\": \"item-5\",\n              \"text\": \"Second clue: the handwriting\",\n              \"done\": false\n            }\n          ]\n        }\n      ]\n    },\n    {\n      \"id\": \"col-done\",\n      \"title\": \"Done\",\n      \"cards\": [\n        {\n          \"id\": \"card-prologue\",\n          \"title\": \"Cut the prologue\",\n          \"description\": \"Moved what mattered into chapter 1; the rest is in ARCHIVE.\",\n          \"checklist\": [\n            {\n              \"id\": \"item-6\",\n              \"text\": \"Move the father's line to chapter 1\",\n              \"done\": true\n            },\n            {\n              \"id\": \"item-7\",\n              \"text\": \"Archive the old opening\",\n              \"done\": true\n            }\n          ]\n        }\n      ]\n    }\n  ]\n}\n";

/** The book as it is now. Paths are relative to the book folder. */
export const BOOK_FILES: Record<string, string> = {
  "SUMMARY.md": SUMMARY,
  ".flaire/dictionary.txt": DICTIONARY,
  ".flaire/tasks.json": TASKS,
  "Chapters/chapter001.md": CHAPTER_1,
  "Chapters/chapter002.md": CHAPTER_2,
  "Chapters/chapter003.md": CHAPTER_3,
  "Characters/mara.md": MARA,
  "Characters/tobin.md": TOBIN,
  "Characters/keld.md": KELD,
  "Plot/main.md": MAIN_PLOT,
  "Plot/subplot-unlit-boats.md": SUBPLOT,
  "Locations/lighthouse.md": LIGHTHOUSE,
  "Locations/harrow-point.md": VILLAGE,
  "ARCHIVE/old-opening.md": OLD_OPENING,
  "ARCHIVE/cut-scene-the-boat.md": CUT_SCENE,
};

/** Folders that exist even when empty. */
export const BOOK_FOLDERS = ["Chapters", "Characters", "Plot", "Locations", "ARCHIVE", ".flaire"];

export interface HistoryStep {
  daysAgo: number;
  /** Local time, "HH:MM". */
  time: string;
  /** What the app would have written, e.g. "Saved Chapters/chapter001.md". */
  action: string;
  /** Files written (text) or deleted (null). */
  files: Record<string, string | null>;
}

/** How the book got here: replayed into its git history when the demo starts. */
export const HISTORY: HistoryStep[] = [
  {
    daysAgo: 6, time: "09:12", action: "Started the book",
    files: {
      "SUMMARY.md": SUMMARY,
      ".flaire/dictionary.txt": DICTIONARY,
      ".flaire/tasks.json": TASKS,
      "Chapters/prologue.md": PROLOGUE,
      "Chapters/chapter001.md": CHAPTER_1_DRAFT,
      "Chapters/chapter002.md": CHAPTER_2_DRAFT,
      "Characters/mara.md": MARA_DRAFT,
      "Characters/tobin.md": TOBIN,
      "Characters/keld.md": KELD,
      "Plot/main.md": MAIN_PLOT,
      "Plot/subplot-unlit-boats.md": SUBPLOT,
      "Locations/lighthouse.md": LIGHTHOUSE,
      "Locations/harrow-point.md": VILLAGE,
      "ARCHIVE/old-opening.md": OLD_OPENING,
    },
  },
  { daysAgo: 4, time: "18:40", action: "Saved Chapters/chapter001.md", files: { "Chapters/chapter001.md": CHAPTER_1 } },
  { daysAgo: 3, time: "21:05", action: "Created Chapters/chapter003.md", files: { "Chapters/chapter003.md": "" } },
  { daysAgo: 3, time: "22:31", action: "Saved Chapters/chapter003.md", files: { "Chapters/chapter003.md": CHAPTER_3 } },
  { daysAgo: 2, time: "10:24", action: "Saved ARCHIVE/cut-scene-the-boat.md", files: { "ARCHIVE/cut-scene-the-boat.md": CUT_SCENE } },
  { daysAgo: 2, time: "10:31", action: "Deleted Chapters/prologue.md", files: { "Chapters/prologue.md": null } },
  { daysAgo: 1, time: "16:20", action: "Saved Chapters/chapter002.md", files: { "Chapters/chapter002.md": CHAPTER_2 } },
  { daysAgo: 1, time: "16:48", action: "Saved Characters/mara.md", files: { "Characters/mara.md": MARA } },
];
