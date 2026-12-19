"use strict";
/* ============================================================
   FILE: js/config.js
   SETTINGS - all the numbers you may want to tweak (drone count, timeline, colours, recording).
   Needs (loaded before): nothing
   ============================================================ */

/* =====================================================================
   1. SETTINGS
   ===================================================================== */
const DRONE_COUNT = 7000;

// The show timeline (seconds): each stage ends at these times
const LAUNCH_END = 2;       // drones rise from the ground into a swirl
const SWIRL_END = 4;        // swirl keeps turning
const SPHERE_END = 6;       // swirl becomes a rotating ball
const BALL_END = 8;         // ball keeps turning
const PORTRAIT_END = 12;    // ball turns into the portrait (and name)

const CAMERA_DISTANCE = 2.3;                  // simple perspective
const WARM_COLOR = [1, 0.8, 0.7];             // portrait colour (r, g, b from 0 to 1)
const NAME_COLOR = [1, 226 / 255, 168 / 255]; // letters colour
const FIREWORK_FIRST_DELAY = 0.8;
const BUSY_FIREWORKS = [3.5, 13];             // more fireworks during this time window
const SHOW_END = 20;                          // seconds: an auto-recording stops here (the "end" of the show)
const RECORD_FPS = 30;
const RECORD_BITRATE = 6e6;                   // video quality of the recording
