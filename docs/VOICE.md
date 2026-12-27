# The voice demos

This document gives the rules for the sound and for the orb on the homepage, and the reason for
each rule. The code has no comments, so read this document before you change the code.

## Files
- `lib/voice-player.ts` plays all the voice clips. The orb uses it.
- `components/home/MoodPlayer.tsx` is the orb. `components/home/Hero.tsx` holds it.
- `lib/spoken-lines.ts` makes the list of lines that the orb can say.
- `lib/orb-paint.ts` paints the orb. `lib/orb-attention.ts` makes it follow the pointer.
- `scripts/transcode-audio.mjs` makes the `.opus` and `.m4a` files from the WAV masters.

## Sound
- **One voice at a time.** A new line stops the line that plays.
- **A line stops at a pause.** The player finds the quietest point in the next 280 ms and fades the
  line there. The new line starts after the fade, so two lines do not overlap.
- **Do not use `audio.volume` for a fade.** iOS ignores it, and the line stops with a click. Use a
  Web Audio gain node.
- **The newest press wins.** A clip that loads after a newer press does not play.
- **The iPhone silent switch** stops Web Audio. `navigator.audioSession.type = "playback"` prevents
  this where the browser has it.
- **Loudness.** The masters are at about -30 LUFS, which is too quiet for the web. The
  script sets the `.opus` and `.m4a` files to about -18 LUFS. It keeps 30% of the
  difference between moods, so a soft mood stays softer. It does not change the masters.
- **Edges.** The script removes the silence before the first word, because that silence is a delay
  after each press. It adds 250 ms of silence after the last word.
- **The owner chose these louder files** (2026-12-27) after a comparison with plain encodes of the masters.
- **Decode each clip at the sample rate of the output.** `context.decodeAudioData` does this. The
  player decoded at 48 kHz before, and many headphones operate at 44.1 kHz. Chrome and Safari then
  change the rate during playback with a low-quality method. The distortion was -24 dB at 9 kHz.

## The orb
- **The orb is the play button** (owner decisions, 2026-12-26). The page shows no play symbol and no
  text round the orb. The owner rejected small mood names round the edge.
- **The orb is the sun in the hero photo** (owner request, 2026-12-26). The photo has the light of a
  low sun but no sun. The hero and the orb are one screen, with no scroll effect. We tried a pinned scroll
  transition, and it was two pages with a fade.
- **It must stay ambiguous.** It has no names, quotes, cards or instructions. The owner saw and
  rejected names round the edge, one large word, a page of quotes, large panels and a carousel. They
  are in the git history.
- **The veil and the halo put the orb in the photo.** The veil on the photo is at 42%, and it goes to
  56% while she speaks. The halo takes the first colour of the paint. With a brighter photo, the orb
  looks like a sticker.
- **The mask cuts the disc at 96%.** The shader ends the paint on near-black, and on the sky that edge
  shows as a dark outline.
- **On a phone, the orb is above the headline in the page flow.** In the HTML, the headline is first.
- **Each press says the next line of one loop** (owner decision, 2026-12-27). The position of the press
  has no effect. `LOOP` in `lib/spoken-lines.ts` gives the order. Each visit starts at the first line.
- **The order has a reason.** The first line is short and funny, because a visitor hears it with no
  context. Private lines and work lines then alternate. "Got it. Anything else?" follows the revenue
  report, as in a real conversation. The letter is the longest line, so it is last. The loop then goes
  back to the joke. Two lines in sequence have different colours.
- **A pointer on the orb shows the colour of the next line.**
- **A press while she speaks stops the line.** The press after that says the next line. A second press
  in less than 400 ms is a double-click, and the orb ignores it.
- **When a line stops, the colour goes back to rest.** It holds for 3.2 s after a complete line and
  for 0.6 s after an interruption.
- **Touch.** A vertical swipe that starts on the orb moves the page (`touch-action: pan-y`). A
  touch that moves more than 10 px is not a press.
- **The voice changes colour, light and size, not speed** (owner decisions, 2026-07-31 and
  2026-12-26). The orb grows by a maximum of 3.5%. The paint flows at one speed (`FLOW_SPEED`).
- **Do not multiply time by a value that changes.** The shader did this with the energy of the mood.
  Each new line then moved the paint through all the time since the page opened, and the colours
  went very fast. Add to the clock on each frame, as `flowRef` and `orbitRef` do.
- **Attention.** The colour leans toward a pointer that comes within four radii of the orb. A stroke
  across the orb pulls the paint, and the paint then settles. A finger does the same on a phone. The
  orb does not use the tilt of a phone, because iOS shows a permission question for it.
  `lib/orb-attention.ts` has the values.
- **Reduced motion.** The flow is slower, the orb does not change size, and it does not follow the
  pointer.

## The lines
- **Use only the lines that the owner approved** (2026-12-26): the seven in `voice.moods` and the
  quick reply. Excited has no approved line.
- The homepage has only the voice of Mel. The lines of Chel stay in `chel.everyday`, and `MoodPlayer`
  can still change to that voice.

## Paint
- `genPalette` gives four colours for each mood. The fourth colour is 80 degrees from the mood
  colour. A complement (167 degrees) made grey areas where the colours mixed.
- A mood with low chroma (Tender) stays muted. Without this, Tender and Soothing look the same.
- At rest, the colour moves between two accents of the voice (`restingAccents`): amber and coral for
  Mel, rose and plum for Chel. The orb does not show the other moods until a visitor asks for one.
- The hover colour is a mix of two palettes. A mix of two accents gives a hue that belongs to no
  mood.

## WebGL recovery
- A canvas that loses its context can show white. The static disc below the canvas and the
  fallback disc prevent this.
- Get `WEBGL_lose_context` while the context is good. After a loss, the browser returns `null`.
- The browser can give a dead context at creation, and that context does not recover. `glEpoch` makes a new canvas.
- Do not call `loseContext()` in the cleanup. React Strict Mode uses the same canvas again.
- Set `rafRef` to 0 in the cleanup. If you do not, the orb does not move after a browser Back in
  WebKit.
- The paint loop decreases the resolution on a slow GPU and increases it again when the GPU
  recovers.
