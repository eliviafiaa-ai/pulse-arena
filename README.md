# Pulse Arena — 60-Second Reflex Rush

A booth-ready reflex game built for the **Cloud9 x JetBrains Hackathon** (Event Mini Game category).
One run lasts 60 seconds: tap the blue pulses, chain combos to raise your multiplier,
grab rare gold pulses, and never touch the red decoys.

![Pulse Arena gameplay](screenshots/gameplay.png)

## Why it works at a booth

- **Understood in 5 seconds** — one verb (tap), three clearly colour-coded targets.
- **Instant hook** — 3-2-1-GO countdown under two seconds, targets on screen immediately.
- **Escalating drama** — spawn rate and decoys ramp up, a 9-second **Golden Rush** mid-run,
  and a **Sudden Death** final 10 seconds with double points.
- **Juice** — particles, shockwaves, screen shake, hit-stop, floating score text,
  combo banners, and fully procedural WebAudio sound (pitch rises with your streak).
- **Replay loop** — local booth leaderboard with player names, a "beat the booth best" target,
  a daily challenge score, and one-tap instant restart.
- **Attract mode** — after 14 idle seconds the arena demos itself behind the menu
  with a pulsing "TAP TO PLAY" banner to pull in passers-by.

## How to play

| Action | Input |
|---|---|
| Tap a pulse | Mouse click / touch tap |
| Keyboard play | Arrow keys move the crosshair, **Space** shoots |
| Pause | **P** or **Esc** (auto-pauses when the tab hides) |
| Mute | **M** or the speaker button |
| Start / play again | Button, **Space**, or **Enter** |

Scoring: pulse 100 pts (+ up to 60 speed bonus, +40 bullseye), gold pulse 300 pts,
decoy −150 pts and combo reset. Every 8-streak raises the multiplier (up to ×5).
Letting a pulse expire also breaks your streak. Final 10 seconds pay double.

## Run it

No build step, no dependencies, works offline after first load:

```bash
# any static server, e.g.
python3 -m http.server 8000
# then open http://localhost:8000
```

Or simply open `index.html` in a browser.

## Tech

- Vanilla HTML/CSS/JavaScript, Canvas 2D rendering at 60 fps, devicePixelRatio-aware.
- All artwork is drawn procedurally on canvas; all sound is synthesized with WebAudio.
  **No external assets, no copyrighted IP, no logos.**
- Leaderboard persists in `localStorage` on the booth machine.

## License

MIT — see [LICENSE](LICENSE).


## v2 tuning (24 Dec 2026)
Tiered daily targets (Bronze 6,000 / Silver 15,000 / Gold 28,000 / Legend 42,000, calibrated from real play), adaptive difficulty (target size/lifetime/speed/decoy rate follow your accuracy), moving targets, shield pickup that saves a streak once, chain-lightning bonus from gold pulses, wave announcer banners, and end-of-run rank titles (Rookie → Booth Legend) with points-to-next-rank.

## v3 — one unified version (24 Dec 2026)
Procedural synthwave BGM whose intensity/tempo/filter follow the run (menu-quiet,
Golden Rush / Sudden Death full blast; separate music mute), a living arena
(beat-pulsing nebula, announcer, synth crowd cheers), a clear mission framing
with 3 daily missions (+1,000 pts each) and a live objective chip bar
(next tier, rival to pass, mission progress) that stays clear of the play area.

The former separate "Pulse Arena LIVE" build is merged into this version —
this is now the single official build:
- **Live global leaderboard** over public Nostr relays (signed kind-30078
  score events, ephemeral per-device key, no account/server/API key) with
  ghost-rival tracking ("X pts to pass {name}"), pass notifications, a live
  score feed, and async challenge links (`?challenge=Name:Score`).
- The old pulse-arena-live URL redirects here, preserving challenge links.
- BGM master level raised ~3x with a limiter so it is loud on phone
  speakers without clipping; SFX stay on top.
