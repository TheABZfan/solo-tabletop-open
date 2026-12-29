# The recorded-instrument music

About 340 tracks in 16 sets, composed by `compose.py` (and `metal.py`, the power metal) and played note by note with free recordings of real instruments. The finished
music is about 1 GB, so it is not in git, and not in the installer: it sits in
`Documents\Solo Tabletop\Music` (or `C:\Solo Tabletop Open\Music`), one folder a set, with `music.json` telling the app what there is (`src/main/recordedMusic.ts`). Without that
folder the app plays its original music.

- `tracks.txt`: one line a track: tempo, key, metre, who plays what, and the hidden tags the GM picks by. Start here to change or add one.
- `theory.py`: scales, chord plans and the tune writer. `grooves.py`: drum patterns. `player.py`: plays the recordings and mixes them.
- `compose.py`: puts a track together (who comes in when, fills, build-ups, endings). The same line always gives the same music.
- `drumming.py`: pieces where the drums are the music, also arranged by hand (style `drums`).
- `suite.py`: the long pieces, arranged by hand in movements on another track's tunes (style `suite` in `tracks.txt`).
- `metal.txt`, `metal.py`, `amp.py`: the power metal set. One line a track as well: tempo, key, the order of its sections, colours, tags.
  `amp.py` holds the guitar amp and speaker and the drum kit's mix.
- `banks.py`: turns the downloaded recordings into tuned instruments, once.

## Making tracks

Needs Python with numpy, scipy and soundfile, and ffmpeg. All of it fits in a cloud container; a track takes about 25 s, four at a time.

    python banks.py <downloads> <MuseScore_General_Full.sf2> <banks>     about 2 minutes; add instrument names to redo only those
    python compose.py <banks> <out> ["Hold the Line" | combat ...]        everything, or just these tracks or sets
    python amp.py <downloads> <banks>                                     the guitars, bass and rock drums, a few seconds
    python metal.py <banks> <out> ["Stormborn" ...]                       the power metal, about a minute a track, four at a time
    python compose.py manifest <out>                                      music.json, last

Then copy `<out>` into the Music folder. New tracks and new sets need no app update, only a restart of the app.

`banks.py` checks tuning by listening to each note, because file names lie: many libraries count octaves differently, and some second
takes are really the next note up. If you add an instrument, look at the line it prints: the range must be the real one.

## Where the recordings come from

| Folder in `<downloads>` | From | Licence |
| --- | --- | --- |
| `sso` | github.com/peastman/sso | Creative Commons Sampling Plus 1.0 (Sonatina Symphonic Orchestra) |
| `VCSL` | github.com/sgossner/VCSL | CC0 |
| `ganjo` | github.com/sfzinstruments/ganjo | CC0 |
| `button-accordion-HN` | github.com/freepats/button-accordion-HN | CC0 |
| `aliexpress-erhu` | github.com/sfzinstruments/aliexpress-erhu | CC0 |
| `cithara-barbarica` | github.com/sfzinstruments/cithara-barbarica | CC0 |
| `karoryfer.sneakybass` | github.com/sfzinstruments/karoryfer.sneakybass | CC0 |
| `karoryfer.black-and-green-guitars` | github.com/sfzinstruments/karoryfer.black-and-green-guitars | CC0 |
| `karoryfer.growlybass` | github.com/sfzinstruments/karoryfer.growlybass | CC0 |
| `DrumGizmo.MuldjordKit` | github.com/sfzinstruments/DrumGizmo.MuldjordKit | CC BY 4.0 |
| (the `.sf2` file) | MuseScore General, Debian package `musescore-general-soundfont-lossless` | MIT |

Clone the guitars with `git clone --no-checkout`, put `* -text` in `.git/info/attributes`, then check out: their
own `.gitattributes` makes git damage the recordings.

CC BY 4.0 asks for credit: "Drums: MuldjordKit by Lars Muldjord, for DrumGizmo".

Sampling Plus 1.0 allows using the recordings in new music, commercial or not, and asks for credit: "Uses recordings from Sonatina
Symphonic Orchestra by Mattias Westlund". It does not allow advertising use. Keep the credit if the music is ever shared.
