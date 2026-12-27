# The art

Every picture the game uses lives here, and `content/art.js` lists them: each slot's file name, size and whether it's here yet. A slot without its file shows a labeled stand-in.

| Folder | What goes in it | Size |
| --- | --- | --- |
| `portraits/captains/` | The captain and mentor sets (`set_age.webp`, with a `_patch` twin) | 640 × 960 |
| `portraits/characters/` | Named officers, Legendaries and main characters | 640 × 960 |
| `ships/` | One woodcut per ship class | as they are |
| `nodes/` | Town backgrounds, subject on the right | 1600 × 1000 |
| `plates/` | Setpiece pictures, subject on the right | 1500 × 1000 |
| `objects/` | The seven menu objects, cut out | 1024 × 1024 |
| `objects/small/` | The same seven, small, for the menu bars | 162 × 162 |
| `ui/` | The title screen | 1600 × 1000 |
| `map/` | The sea chart | 3000 × 2000 |
| `fonts/` | The game's fonts and their license | |

Folders appear when their first picture arrives. To add one: save it as WebP under the slot's name, set `ready` to `true` in `content/art.js`, and run the tests.
