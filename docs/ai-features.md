# The AI features

Each AI feature is a row under **AI Settings → Routing by feature**, with its own engine preset —
the model and settings it runs on. Every feature runs on your computer by default.

## Create a card's picture

**Create picture** on a card ([Your films](films.md)). It creates the picture of a character, a place, a prop
or a look from the card's description, with **FLUX.2 [klein] 4B** (Apache-2.0) on the
stable-diffusion.cpp engine — about half a minute on an 8 GB graphics card. The words it creates from
are your description put into a sentence for each kind of card; **App Settings → General → The words
pictures are created from** changes those sentences. A character is created full length on plain
grey, so every shot that uses the card can keep their face and clothes; a place is created empty, in
the film's look.

The first time, the Cards tab says what the feature still needs — the picture engine to install and
its model to download (about 8.7 GB) — and offers both in place. Each press of **Create again** makes
a new picture; the old one goes.

## Plan the shots

**Plan the shots** on a film's Shots tab ([Your films](films.md)) runs three steps on the
**Planning** preset: **Find the story's cards** (a card for each character, place and prop the
story needs), **Plan the shots** (the whole story as shots, in order) and, after you change a shot
by hand, **Carry a change forward** (the later shots your change affects). Each answer is held to the
film's own cards — a shot can only name cards the film has — and checked before it is kept: a card a
shot's words name but its list missed is added, and a shot with a line is given time to say it.

The preset thinks before it answers, with room to finish (the **medium** thinking level). It runs on
the local model you set up — **Gemma 4 26B-A4B** is the one it was tested with (Apache-2.0); a plan
takes about six minutes on an 8 GB graphics card. A stronger online model can be chosen for the
preset on the AI page. The prompts can be read and changed in the AI page's Lab.

## Create a shot's first frame, and check it

**✦** on a shot, or **Create first frames** ([Your films](films.md)). **Create a shot's first frame**
runs on the **First frames** preset — FLUX.2 [klein] 4B again, with up to three of the shot's cards'
pictures as references (made small: as good by eye, in under half the time). It creates several
candidates, because the picture model sometimes adds a stranger or an extra object.

**Check a first frame** then looks at each candidate with **Qwen3-VL 8B** (Apache-2.0, about 6 GB to
download with its vision part), on the **First-frame check** preset, and the one that best matches its
shot is used. In testing it agreed with a person's eye on 16 of 16 frames. Without that model set up,
the frames are created but not checked, and the app says so; the first one is used.

## Make a shot's clip

**Make the clip** on a shot ([Your films](films.md)) runs on the **Clips** preset: **LTX-2.3** (22B,
distilled, about 27 GB to download with its parts), which makes the picture and the sound together,
on the stable-diffusion.cpp engine. On an 8 GB card a 4-second clip at 1280 × 704 takes about seven
minutes; the model's weights stream from the drive, so it needs about 20 GB of the computer's memory
and room on the drive. Two of Lightricks' add-ons come with it: **Union Control**, which follows a
guide video, and **Motion Track Control**, which follows drawn paths.

Licences: LTX-2.3 and its add-ons are under the LTX-2 Community License — free for commercial use
for anyone under US$10 million a year in revenue, with no rights claimed in what you make. Its text
part, Gemma 3, is under Google's Gemma Terms of Use, which allow commercial use.

## Speak a shot's line

**Speak** on a shot with a line, **Speak lines**, or **Make the voice** on a character's card ([Your
films](films.md#voices)). The voices are **JustVoice**'s: its server makes each character's voice — its
language model writes the voice's description from the card and the story, a voice-design model makes it,
and a cloning model speaks every line from one kept audition — and JustDirect asks for models whose
licence lets you sell what they make (each card names them, with JustVoice's word for each). Which models
those are is JustVoice's choice and setting; JustDirect needs JustVoice open (or its server running) at
**App Settings → General → Voices → JustVoice's address**.

A character whose card carries a voice recording is cloned from it by JustVoice instead — following it word
by word when the card says what the recording says.

A clip made after its line is spoken is drawn to that voice: the clip model hears it and moves the
mouth with it.

## Repair a talking clip's lips

**Repair lips** on a talking clip ([Your films](films.md#clips)), offered once **Offer lip repair on
talking clips** is on in **App Settings → General → Clips**. It runs on the **Lip repair** preset:
**LatentSync 1.6** (about 2.1 GB to download) on the audio.cpp engine, which finds the face in each
frame and redraws the mouth to the line's voice; FFmpeg then makes the frames and the voice into a
new clip. **Lip repair steps** and **Lip repair guidance** in the same Settings group are its own
(20 and 1.5 to start). It is slow — many minutes for a few seconds of clip — and its answer holds about
6 seconds at 1280 × 704 at most, so a longer clip is refused.

Licence: LatentSync itself is Apache-2.0, but its package includes InsightFace's face detection and
landmark models, which are for non-commercial research only — which is why it's off until you turn
it on, and why a film made with a repaired clip can't be sold.

## Make music and sound effects

**Make it** on a film's Cut tab ([Your films](films.md#music-and-sound-effects)). Music runs on the
**Music** preset with **Stable Audio 3 Medium** (about 3.6 GB to download); sound effects on the
**Sound effects** preset with **Stable Audio 3 Small SFX** (about 1.7 GB). Both run on the audio.cpp
engine, each in a few seconds once loaded; the Cut tab offers the engine and the model the first time.

Licence: the Stability AI Community License — free for commercial use for a person or business under
US$1 million a year in revenue.

A song — music with lyrics — runs on the **Songs** preset with **ACE-Step 1.5 Turbo** (MIT, about 6.2 GB to
download): a minute of song in about 12 seconds on an 8 GB card.

## Changing what a feature runs on

Select the feature under **Routing by feature**: its preset can be pointed at another model, and its
settings (steps, guidance) changed. **Reset** puts the original back.
