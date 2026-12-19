"use strict";
/* ============================================================
   FILE: js/controls.js
   TOP-RIGHT BUTTONS - pause, restart, mute, settings, auto-pause when tab is hidden.
   Needs (loaded before): recorder.js, ui-setup.js, show.js
   ============================================================ */

$("pauseButton").onclick = () => {
  const pause = !show.isPaused;
  show.pause(pause);
  if (recorder) {                                            // keep the video in step with the show
    if (pause && recorder.state === "recording") { recorder.pause(); recPausedAt = performance.now(); }
    else if (!pause && recorder.state === "paused") { recorder.resume(); recPausedTotal += performance.now() - recPausedAt; recPausedAt = 0; }
  }
  $("pauseButton").textContent = pause ? "▶" : "❚❚";
  if (songUrl) { if (pause) music.pause(); else music.play().catch(() => {}); }
};
$("restartButton").onclick = () => {
  const wasRecording = !!recorder, wasAuto = recAutoStop;
  if (wasRecording) stopRecording(true);                     // throw away the old take...
  show.restart();
  if (wasRecording) { if (show.isPaused) $("pauseButton").click(); setTimeout(() => startRecording(wasAuto), 0); }   // ...and record a fresh one
  if (songUrl) { music.currentTime = 0; music.play().catch(() => {}); }
};
let muted = false;
$("muteButton").onclick = () => {
  muted = !muted;
  if (speakerGain) speakerGain.gain.value = muted ? 0 : 1;   // recording still keeps the song
  else music.muted = muted;
  $("muteButton").style.opacity = muted ? 0.4 : 1;
};
$("settingsButton").onclick = () => {                       // back to the setup screen
  if (recorder) stopRecording();                             // keep what was recorded so far
  if (show) show.stop();
  show = null;
  music.pause();
  $("controls").style.opacity = 0;
  $("setup").style.display = "flex";
};
document.addEventListener("visibilitychange", () => {       // pause when the app goes to background
  if (document.hidden && show && !show.isPaused) $("pauseButton").click();
});
