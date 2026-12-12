# LLR — Losted Love Reincarnage 💔❤️

**Story:** Monsters kidnapped your love (Princess Mira). Aarav — a brave young hero with a golden heart — embarks on an **endless journey** across the forest, haunted castle and volcano zones to rescue her.

- 🎮 **Endless Journey** — platforms get harder with distance
- ⚔️ Fight goblin monsters with a sword, take damage, keep going
- ❤️ Collect Love Shards (score + XP)
- ⭐ Level up → choose **Unique Powers** (Heart Pulse, Meteor Call, Inferno, Frost Freeze, Magnet Soul, Chain Lightning, Miracle Mend)
- 👑 Every 1000m → **Boss: Rakshas Raj** — defeat him to rescue Mira!
- 📈 **Progress saved** in localStorage (best distance, hearts, rescues)
- 🔉 Synth sounds, VFX, screen shake, parallax backgrounds, fireflies — no external assets

## Controls

| Key | Action |
|-----|--------|
| ← → / A D | Move |
| SPACE / W / ↑ | Jump (double-jump) |
| J | Attack |
| K | Special Power |
| L | Dash |
| P | Pause |
| M | Mute |

Touch controls appear automatically on mobile.

## Run locally

No build step — it's a single-page static game.

```bash
python3 -m http.server 8765
# open http://localhost:8765/index.html
```

Files: `index.html`, `style.css`, `game.js`, `assets/opt/bg-*.jpg` + `logo.jpg`, `sprites/{hero,heroine,enemy,boss}.png`

## Checklist for CrazyGames publishing
- Onboarding shown in gameplay on first run (skippable)
- Clear goals, simple controls, clear UI
- Fast load — all assets local & optimized
- No external network requests — all graphics generated locally
