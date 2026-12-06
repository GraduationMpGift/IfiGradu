# Memories: how to change them

Every memory spot on the map (the little yellow "!") has its own folder here: `01`, `02`, … `13`.
Nothing in the code needs to change.

## Photos and videos

Each folder holds three files named `1`, `2` and `3`: the three polaroids, in order.

- **To change a photo:** replace `1.jpg` with your own picture, named `1` (`1.jpg`, `1.png`, `1.webp` …).
- **To use a video instead:** delete `1.jpg` and put in `1.mp4` (or `1.webm`, `1.mov`). It plays by itself,
  **with no sound, in a loop**.
- Keep only one file per number: if there is both `1.mp4` and `1.jpg`, the video wins.
- Phone file names in capitals (`1.JPG`, `1.MOV`) work too.

Keep them light, so the page opens quickly on a phone:

| | Format | Size |
|---|---|---|
| Photo | JPG or WebP | longest side about 1600 px, about 300 KB |
| Video | MP4 (H.264) | 720p, a few seconds, about 3 MB |

Square-ish pictures look best on the small polaroids (they are cropped to a square there);
up close the whole picture is shown.

## The text

`memory.json` in each folder:

```json
{
  "title": "Ανάμνηση 1",
  "text": "A few lines about this place ✨",
  "captions": ["under the first polaroid", "under the second", "under the third"]
}
```

- `text` can have line breaks: write `\n` where a new line should start.
- `captions` are optional; leave one empty (`""`) for no caption.
- To show more or fewer than three polaroids, add `"count": 4` (and put in `4.jpg`).
- For a memory with only text (no photos), write `"count": 0`: the text then stands alone in the middle of the card. Leave out `"title"` for no title.

## Where the spots are

The graduation is set at the top of `spots.json`: `"graduation": { "folder": "09", "after": 5 }`. Its mark stays grey
and locked until `after` other memories have been opened (a message says how many are left). Change the
number to make it easier or harder. Add `?unlock=1` to the address to open it anyway while testing.

`spots.json` lists each folder with its place on the map: `x` and `z` are the numbers shown next
to the mouse in the game. `near` is only a note for you. To move a spot, change its `x` and `z`; to add
one, copy a folder (for example to `14`), and add a line for it to `spots.json`.

The stand-in pictures can be made again with `tools\memory-placeholders.ps1` (it never touches a
number that already has a file).
