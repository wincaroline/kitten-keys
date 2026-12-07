---
name: add-song
description: Turn sheet music (a PDF or an image of a score) into a new Kitten Keys song, arranged as a duet where the piano is level 1 and plays the melody and the violin is level 2 and plays the accompaniment. Use when the user runs /add-song or asks to add a song to the game from sheet music.
argument-hint: <path to PDF or image> [title or notes]
---

# /add-song — sheet music → Kitten Keys duet

The user gives a PDF or image of sheet music (path in `$ARGUMENTS`, or attached to the message). You read it, arrange it as a **piano level 1 (melody) + violin level 2 (accompaniment)** duet, and add it to the `SONGS` array in `index.html`.

If no file was given, ask for one. Extra words in `$ARGUMENTS` (a title, "only the chorus", "keep it in F") are instructions that override the defaults below.

## 1. How the game stores a song

Songs live at the top of the `<script>` in `index.html`, in `const SONGS = [ … ];`. Read the existing entry (Jingle Bells) before writing a new one. Each song is:

```js
{
  id: 'twinkle-twinkle',            // kebab-case, unique; it is the URL hash
  title: 'Twinkle Twinkle Little Star',
  by: 'Traditional · duet arrangement',   // composer/source · "duet arrangement"
  level: 'Piano level 1 · Violin level 2',
  bpm: 92, beats: 4, bars: 16,      // beats per bar (x/4 time only), total bars
  violin: P('…'),                   // accompaniment
  rh: P('…'),                       // piano right hand = melody
  lh: P('…'),                       // piano left hand = simple bass
  lyrics: '…',                      // '' if the song has no words
  fingers: '…',                     // right-hand finger numbers, see below
  lfingers: '…'                     // left-hand finger numbers
}
```

`P('start,length,midi start,length,midi …')` — each note is three numbers:
- **start**: beats from the very start of the song (bar 1 beat 1 = 0; in 4/4, bar 2 starts at 4).
- **length** in beats: only `4, 3, 2, 1.5, 1, 0.5` (whole, dotted half, half, dotted quarter, quarter, eighth). Nothing else can be drawn.
- **midi**: 60 = middle C, +1 per semitone (C4 60, D 62, E 64, F 65, G 67, A 69, B 71, C5 72; G3 55, C3 48, C2 36).

Rules the renderer imposes (the check script enforces them):
- **One note at a time per part**, sorted by start, no overlaps. No chords.
- **Rests are gaps** between notes; they are filled in automatically.
- **A note may not cross a barline** — ties are not drawn. Split or shorten it.
- **Time signature is x/4 with beats = 2, 3 or 4.** 6/8 → rewrite as 3/4 with each eighth becoming a quarter (twice the bars), and tell the user. Other meters: ask.
- **No key signature; every black key is spelled and drawn as a sharp** (B♭ shows as A♯), once per bar, and **natural signs are never drawn**. So in one bar never follow a sharp with the natural of the same note (F♯ then F). Prefer keys whose notes are white keys or sharps.
- **Lyrics**: one space-separated token per **rh** note, in order, bars separated by `|`; a word broken across notes ends with `-` (`Jin- gle`). A note with no syllable gets an empty token (two spaces). The token count must equal the number of rh notes.
- **Fingers**: `fingers` has one right-hand finger number (1 = thumb … 5 = little finger) per **rh** note; `lfingers` has one left-hand finger number per **lh** note. Both are in order, bars separated by `|`, like the lyrics; a bar with no notes stays empty (`|5|2`). The counts must equal the number of notes. They are drawn on the sheet (right hand above, left hand below), on the keys she should press and on the falling notes.
- **On-screen keyboard is C2–C5 (36–72)**: piano notes outside it can't light up.

## 2. Read the sheet music

- PDF: read it with the Read tool (use `pages` for long files; the `pdf` skill helps if the PDF is scanned or text-only). Image: read it with the Read tool. If a page is too small to read, render/crop it larger (e.g. `pdftoppm -r 200 -png`, or `sips` to crop) into the scratchpad and read the crops.
- Write down, in a scratch file, bar by bar: title, composer/lyricist, time signature, key signature, tempo marking, the **melody** (top line / vocal line), **chord symbols or the harmony** (from chord symbols, the left hand or the bass line), and the **lyrics** (first verse only).
- Mark pickup (anacrusis) bars, repeats, first/second endings and D.C./D.S. Unroll repeats into straight bars.
- If a passage is illegible or ambiguous, ask the user about those bars instead of guessing. If the piece is copyrighted and not something the user owns or is clearly using for private practice, that is their call — but don't invent a title or attribution that isn't on the page.

## 3. Arrange

**Length and form.** Use the whole piece if it is ≤ 32 bars after unrolling repeats; otherwise take the first verse + chorus (aim for 16–32 bars) and tell the user what you cut. Prefer a multiple of 4 bars. A pickup: either drop it and start on the downbeat, or make bar 1 a full bar starting with rests — say which.

**Key.** Keep the original key if the melody fits the rules above. Otherwise transpose to **C major (or A minor)** first choice, **G major (or E minor)** second, and say so. Pick the transposition that keeps the melody in C4–C5.

**Piano right hand — level 1, the melody.**
- The tune itself, one note at a time, range **C4–C5 (60–72)**; shift by an octave if needed.
- Mostly quarter, half, dotted-half and whole notes. Eighths only where the tune needs them (≤ ~25% of notes); dotted-quarter + eighth is fine. Simplify sixteenths, triplets, grace notes and ornaments to the main notes. Syncopations across the beat → put the note on the beat.
- Leaps of more than a fifth only where the tune really jumps.
- Long held notes into the next bar → end at the barline.

**Piano right hand fingering.** Give every rh note a finger, the way a level 1 method book would:
- Start in a **five-finger position** (one finger per key, e.g. C position: C1 D2 E3 F4 G5) and stay in it as long as the tune allows.
- When the tune leaves the position, **move the hand at a leap, a rest, a repeated note or a phrase start**, never in the middle of a run of steps. Changing finger on a repeated note (E2 then E1) is a good way to move.
- Neighbouring notes (a step apart) get **neighbouring fingers**, never the same finger twice. A simple crossing (3 over the thumb going down, as in Joy to the World: C5 B4 A3 G2 F1 E3 D2 C1) is fine; keep crossings rare.
- Same phrase, same fingering: when a phrase repeats, finger it the same way.

**Piano left hand fingering.** Pick one five-finger position that covers the bass notes (in the left hand 5 is the lowest note: C position is C3 5, D 4, E 3, F 2, G 1) and keep it for the whole song. If one note falls just outside, let the thumb or little finger step over to it rather than moving the hand. Give each pitch the same finger every time it comes back.

**Piano left hand — level 1, the bass.**
- **One note per bar** (a whole note, or dotted half in 3/4): the root of that bar's main chord, range **C3–G3 (48–55)** preferred, C2–B3 allowed. If the harmony clearly changes mid-bar, two half notes. That's the most a level 1 left hand plays.

**Violin — level 2, the accompaniment.**
- First position only, range **G3–B5 (55–83)**, best between G3 and A5 (55–81); open strings G3 D4 A4 E5 are welcome.
- Steady **quarter notes outlining the chords** (broken chords / arpeggios, like the Jingle Bells violin part: root–3rd–5th–3rd), with a half note at phrase ends and the last bar. Occasional eighth-note passing tones are fine for level 2; no fast runs, no shifts, no double stops.
- It is the accompaniment: keep it **mostly below or around the melody**, avoid doubling the melody note on strong beats, and let it fill the melody's long notes and rests with movement.
- Use the chords from step 2. Where the sheet has no chords, harmonise with I, IV, V(7) (and vi, ii in longer tunes) so they fit the melody's strong-beat notes.
- End on the tonic chord, ideally on the tonic or its 3rd.

**Tempo.** `bpm` from the tempo marking (or a comfortable 80–110 for the style), clamped to 40–160.

## 4. Add it to the game

1. Insert the new object as the last entry of `SONGS` (add a `,` after the previous `}`), formatted like Jingle Bells: one line per field, all notes of a part on one `P('…')` line.
2. Run the check, fix every ERROR and reconsider each WARN:
   ```bash
   node .claude/skills/add-song/scripts/check-songs.mjs "index.html" <song-id>
   ```
3. Start the `kitten-keys` server from `.claude/launch.json` with `preview_start` (the pane can't script `file://` pages), open `http://localhost:<port>/index.html#<song-id>`, screenshot the sheet, and look for wrong-looking bars (missing notes, strange rests, overlapping lyrics). Press Play with the violin turned on for a few bars and check the console for errors. Then go back to the song shelf and confirm the new card shows.
4. Do not commit unless the user asks.

## 5. Report to the user

In a few lines: song title, key (and transposition if any), time signature, bars and bpm; what was simplified or cut (repeats unrolled, rhythms simplified, verse dropped, pickup handled); bars you were unsure how to read; how the violin accompaniment was built (chord source); and where the right hand changes position (which bars), so the user can check the fingering. Mention that the song opens at `index.html#<song-id>`.
