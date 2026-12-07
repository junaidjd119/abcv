# VIDEO SOURCES — GymTranning

Provenance log for the videos and logos used on gymtranning.com.
Only facts confirmed by the site owner (2026-12-07) are recorded here.
Anything not yet confirmed is listed as **unconfirmed** — no claim is made about it.

## YouTube embeds — owner's own channel (confirmed)

- The YouTube channel **Gym Workout & Home Workout** — https://www.youtube.com/@junaidashraf4288 — **is the site owner's own channel** (confirmed by the owner, 2026-12-07).
- The site embeds videos from this channel with the official `lite-youtube-embed` player (Apache-2.0, see `js/lite-yt-embed.min.js` header). Nothing was re-uploaded or copied as a file.
- Credit line + channel link appear on the homepage video section, on `top-5-chest-exercises-for-muscle-growth.html`, `top-5-bicep-exercises-for-muscle-growth.html`, `top-7-back-exercises-for-muscle-growth.html`, and in the site footer (`footer.html`).
- 160 embeds site-wide (143 on the homepage, 17 across the three top-N pages); 131 unique video IDs, all verified live via YouTube oEmbed (2026-12-06 audit).

## Animated videos — Google Gemini (confirmed)

- The 30 animated videos in `animated-videos/` (Abs 13, Arm 4, Butt 4, Calve 4, Legs 3, Back 2) were **made with Google Gemini** (confirmed by the owner, 2026-12-07).
- The owner owns the generated output and Gemini's terms allow commercial use of it, so the clips may be used on this commercial site.
- Frames carry the site's own "GYM TANNING" watermark; no AI-tool watermark is present.

## Logos — self-made (confirmed)

- `logo.png` and `logo_cropped.png` were **made by the site owner themselves** (confirmed by the owner, 2026-12-07).
- Both files are currently unused on the site (the header uses the text/GT monogram); the wordmark spells "GYM TANNING" as made. Removal from the repo is an option only with the owner's approval.

## Video metadata note

- All 202 MP4s were re-encoded with one FFmpeg pipeline (2026-07-10 / 2026-07-15) which stripped original metadata (`creation_time`, author, copyright, camera data). No file today can prove by itself when or by whom it was recorded; this log is the provenance record. Going forward, re-encodes should preserve/add copyright metadata, e.g. `ffmpeg -metadata copyright="© GymTranning" -metadata author="GymTranning"`.

## NOT yet confirmed — no claim made

- **172 real-footage videos in `downloads/`** (`downloads/gym-workouts/`, `downloads/home-workouts/`): the owner has **not yet confirmed** these are their own gym recordings. Counter-evidence noted in the 2026-12-06 copyright audit (same person, same Lahore gym, "GYM TANNING" watermark burned into sampled frames, Canon `MVI_*` filenames, no third-party watermark) is evidence, not proof. Until confirmed, no ownership claim is made here; the video sitemap's uploader claim for these entries should be treated as provisional.
- **`og-image.jpg`**: source/licence **not yet confirmed** by the owner. No claim is made here.
- **Kegel planner videos (6)**: not yet recorded/supplied; when supplied, record their provenance here the same way.

## Audio note

- Animated clips carry an audio track whose source is undocumented; the old `process_videos.py` applied Microsoft Edge-TTS voiceover to `downloads/` videos (since muted, 2026-07-15). If the animated-clip audio is Edge-TTS or another free TTS voice, its terms should be confirmed to allow commercial use, otherwise the audio should be replaced with a royalty-free track or an own recording (replace the audio, not the video).

*Sources: copyright audit 2026-12-06 (`gymtranning-audit/copyright-audit/COPYRIGHT-AUDIT-REPORT.md`); owner confirmations 2026-12-07.*
