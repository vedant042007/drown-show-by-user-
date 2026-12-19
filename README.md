# Drone Show

Turns a photo (and optional name + song) into a 7000-drone light show on a canvas. Pure HTML/CSS/JS, no build step, no libraries.

## Run
Double-click `index.html`. Keep the folder structure as it is.

## Folder layout
```
index.html        page structure (all element ids live here)
css/
  base.css         colour variables (--gold), page, night sky, credit line
  controls.css     round buttons top-right
  setup.css        first screen (photo / name / song / start)
  recording.css    REC button, REC badge, finished-video popup
js/                (loaded in this order - see the <script> tags)
  config.js        settings: drone count, timeline, colours, recording quality
  helpers.js       $(id), seeded random(), smooth()
  text-points.js   letter shapes (GLYPHS) -> drone positions for the name
  photo-points.js  photo -> person detection -> drone positions
  fireworks.js     Fireworks class
  show.js          createShow(): timeline, 3D drawing, glow, main loop
  ui-setup.js      setup screen + START button
  recorder.js      WebAudio + MediaRecorder, video download
  controls.js      pause / restart / mute / settings buttons
```

## Common edits
| I want to...                        | Edit                                              |
|-------------------------------------|---------------------------------------------------|
| change number of drones             | `DRONE_COUNT` in `js/config.js`                   |
| change how long each stage lasts    | `LAUNCH_END`, `SWIRL_END` ... in `js/config.js`   |
| change show length / video quality  | `SHOW_END`, `RECORD_FPS`, `RECORD_BITRATE`        |
| change portrait / name colours      | `WARM_COLOR`, `NAME_COLOR` in `js/config.js`      |
| add a letter or symbol              | `GLYPHS` in `js/text-points.js`                   |
| change firework colours             | `FIREWORK_HUES` in `js/fireworks.js`              |
| change the credit text              | `#credit` in `index.html` AND the `fillText("powered by ...")` line in `js/show.js` (it is also drawn into the recorded video) |
| change theme colour / background    | `:root` variables in `css/base.css`               |

## Notes for developers
- Scripts are plain (non-module) files on purpose: ES modules do not load from `file://`, so they would break on double-click. Files share globals, so **keep the `<script>` order** in `index.html`.
- To add a new file, create it in `js/` and add a `<script src="js/yourfile.js"></script>` line in the right place.
- Each file starts with a header listing what it contains and which files it depends on.
