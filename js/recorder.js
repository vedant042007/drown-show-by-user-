"use strict";
/* ============================================================
   FILE: js/recorder.js
   RECORDING - WebAudio routing, MediaRecorder, download/preview of the video.
   Needs (loaded before): helpers.js, config.js, ui-setup.js
   ============================================================ */

/* =====================================================================
   8. RECORDING (video + song -> downloadable file)
   ===================================================================== */
const recButton = $("recButton");
let recorder = null, recChunks = [], recDiscard = false, recAutoStop = false;
let recStartedAt = 0, recPausedAt = 0, recPausedTotal = 0, recTimer = null, recMime = "", recUrl = null;
let audioCtx = null, speakerGain = null, recAudioDest = null;

function pickMime() {
  const list = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus",
                "video/webm;codecs=vp8,opus", "video/webm"];
  return list.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
}

// Route the song through WebAudio so it can go to the speakers AND into the recording.
// (Must be created inside a tap. An <audio> element can only be connected once.)
function setupAudioGraph() {
  if (audioCtx) { if (audioCtx.state === "suspended") audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  const source = audioCtx.createMediaElementSource(music);
  speakerGain = audioCtx.createGain();
  speakerGain.gain.value = muted ? 0 : 1;
  music.muted = false;                       // muting now happens at speakerGain, so the recording keeps the sound
  recAudioDest = audioCtx.createMediaStreamDestination();
  source.connect(speakerGain); speakerGain.connect(audioCtx.destination);
  source.connect(recAudioDest);
}

const formatTime = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function recElapsed() {
  const now = recPausedAt || performance.now();
  return (now - recStartedAt - recPausedTotal) / 1000;
}

function startRecording(autoStop) {
  if (recorder || !show) return;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    $("message").textContent = "Recording is not supported in this browser.";
    alert("Recording is not supported in this browser. Try Chrome, Edge, Firefox or Safari 14.1+.");
    return;
  }
  const canvas = document.createElement("canvas");
  show.setRecordCanvas(canvas);
  const stream = canvas.captureStream(RECORD_FPS);
  if (songUrl) {
    setupAudioGraph();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    let tracks = recAudioDest ? recAudioDest.stream.getAudioTracks() : [];
    if (!tracks.length && music.captureStream) tracks = music.captureStream().getAudioTracks();   // fallback
    tracks.forEach(t => stream.addTrack(t));
    if (!tracks.length) $("message").textContent = "Note: this browser could not capture the song.";
  }
  recMime = pickMime();
  try {
    recorder = new MediaRecorder(stream, Object.assign({ videoBitsPerSecond: RECORD_BITRATE }, recMime ? { mimeType: recMime } : {}));
  } catch (e) {
    show.setRecordCanvas(null); recorder = null;
    alert("Could not start the recorder in this browser.");
    return;
  }
  const thisRecorder = recorder;
  recChunks = []; recDiscard = false; recAutoStop = autoStop;
  recorder.ondataavailable = e => { if (e.data && e.data.size) recChunks.push(e.data); };
  recorder.onstop = () => {
    stream.getTracks().forEach(t => t.stop());
    if (recorder === thisRecorder) recorder = null;
    if (!recDiscard && recChunks.length) showRecording(new Blob(recChunks, { type: thisRecorder.mimeType || recMime || "video/webm" }));
    recChunks = [];
  };
  recorder.start(1000);
  recStartedAt = performance.now(); recPausedAt = 0; recPausedTotal = 0;
  recButton.classList.add("recording"); recButton.textContent = "⏹";
  $("recBadge").style.display = "block"; $("recTime").textContent = "0:00";
  recTimer = setInterval(() => {
    $("recTime").textContent = formatTime(recElapsed());
    if (recAutoStop && show && show.time >= SHOW_END) stopRecording();      // end of the show
  }, 250);
}

function stopRecording(discard = false) {
  clearInterval(recTimer);
  recButton.classList.remove("recording"); recButton.textContent = "⏺";
  $("recBadge").style.display = "none";
  if (show) show.setRecordCanvas(null);
  if (recorder && recorder.state !== "inactive") { recDiscard = discard; recorder.stop(); }
  else recorder = null;
}

function showRecording(blob) {
  if (recUrl) URL.revokeObjectURL(recUrl);
  recUrl = URL.createObjectURL(blob);
  const ext = blob.type.includes("mp4") ? "mp4" : "webm";
  const fileName = "drone-show." + ext;
  $("recVideo").src = recUrl;
  const link = $("recDownload"); link.href = recUrl; link.download = fileName;
  $("recResult").style.display = "flex";
  if (show && !show.isPaused) $("pauseButton").click();      // pause the show while the person watches the video
}
$("recClose").onclick = () => {
  $("recResult").style.display = "none";
  $("recVideo").pause();
  if (show && show.isPaused) $("pauseButton").click();
};
recButton.onclick = () => { if (recorder) stopRecording(); else startRecording(false); };
