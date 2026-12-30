# The poster

A film of 53 seconds about noble-blood, written in Blood with [Bloodshot](https://github.com/anomalyco/bloodshot), in 1920x1080 at 60 frames a second. It looks like a screen print that moves: paper, blood red, and black ink.

Bloodshot has its own version of Blood, so nothing here belongs to the workspace of this repo.

## The scenes

The music has 108 beats a minute, and every scene ends with a wipe on a beat. The beats are in `poster_film.blood`.

| Seconds | On the screen | The blood | The wipe at the end |
| --- | --- | --- | --- |
| 0 | Noble blood runs red. | A drop falls and hits the line | The stain grows and covers all |
| 4 | The crypto library written in Blood. | A drop with a crown and a monocle | A squeegee |
| 9 | 4.7 GB/s, AES-256-GCM | A bar that shoots across | Five bars leave black |
| 13 | 68,000 signatures a second | The same on black | A wave from below |
| 18 | SHA-2 to post-quantum. Meet the family. | Five members of the family | The blood drains |
| 22 | Secrets do not stay for tea. | A secret in a cup of tea | A squeegee, to the left |
| 27 | Forget to wipe a key? | It runs over the top edge | It covers all, and the music stops |
| 31 | It does not compile. | A stain, and a drop that is not amused | Dots of a print |
| 36 | 33,996 test vectors. All correct. | The crown as a print of dots | A black stain |
| 40 | Pick your blood type. | A bar that carries the line you change | A squeegee |
| 47 | noble-blood, the address, and the note | 57 bars stand up and are the crown | |

## Make it

Use Bloodshot at the commit `703ceeb`, after its own setup.

```sh
mkdir -p ../bloodshot/assets/poster
python film/paper.py ../bloodshot/assets/poster
python film/samples.py samples
python film/track.py samples ../bloodshot/assets/poster/track.wav
film/build.sh ../bloodshot
cd ../bloodshot
./target/poster_film --lint --json
./target/poster_film --no-verify -o D-poster.mp4
```

`film/paper.py` and `film/track.py` need numpy, scipy, soundfile and pillow.

## The track

The track is written and mixed in `track.py`: a funk groove in A minor, with a riff on the bass that comes back in every scene. The sounds of the pictures, such as the squeegee and the drops, are made there too. It has a loudness of -14 LUFS. All recorded notes and drums are in the public domain, under CC0 1.0. These sources say so:

| Sound | Source | Where the license is |
| --- | --- | --- |
| Drums | [Gogodze Seventies](https://audizer.com/free-drum-kits/gogodze-seventies/) by Audizer, from Gogodze Phu Vol II by Karoryfer Samples | `LICENSE.txt` and `README.txt` in the archive |
| Bass | [Swagbass](https://github.com/sfzinstruments/karoryfer.swagbass) by Karoryfer Samples | `LICENSE` in the repo |
| Trumpet, trombone, percussion, cymbals | [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios | `LICENSE` in the repo |
| Guitar | [FSBS clean guitar](https://github.com/freepats/electric-guitar-FSBS-clean) by the FreePats project | `LICENSE.txt` in the repo |

## What it claims, and from where

Change a number in the film when its source changes.

| In the film | Source |
| --- | --- |
| "4.7 GB/s", "AES-256-GCM", "one laptop core, with AWS-LC" | 4,710 MB/s for 1 MiB, the median of 7 rounds on one core of an AMD Ryzen 5 5625U, with noble-blood at `14ad9bd` and Blood 0.0.28 |
| "68,000 signatures a second", "Ed25519, one laptop core, AWS-LC" | 68,030 in a second, from the same measurement |
| "SHA-2 to post-quantum." | The README and `docs/guide` |
| "Secrets do not stay for tea.", "Forget to wipe a key? It does not compile." | `docs/guide/interfaces.md`, "Secret keys", which also says what a wipe cannot do |
| "33,996 test vectors. All correct." | The first table of the README. The film adds its rows up. |
| The line in `provide { }` | `docs/guide/implementations.md` |
| "Pre-alpha. Not audited." | The README |

## Fonts

The fonts in `fonts` are Caprasimo and Space Mono, under the SIL Open Font License beside them.
