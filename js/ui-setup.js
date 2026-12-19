"use strict";
/* ============================================================
   FILE: js/ui-setup.js
   SETUP SCREEN - photo/song/name inputs and the START button.
   Needs (loaded before): all files above, plus recorder.js functions at click time
   ============================================================ */

/* =====================================================================
   7. SETUP SCREEN AND BUTTONS
   ===================================================================== */
const music = $("music");
let songUrl = null;     // chosen song (or null = no music)
let show = null;        // the running show

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

// Start with an empty form: the person must choose a photo
$("photoPreview").style.display = "none";
$("startButton").disabled = true;
$("startButton").style.opacity = 0.4;
$("songName").textContent = "No song selected";
$("message").textContent = "Choose a photo to begin";

$("photoInput").onchange = event => {
  const file = event.target.files[0];
  if (!file) return;
  $("photoPreview").src = URL.createObjectURL(file);
  $("photoPreview").style.display = "";
  $("startButton").disabled = false;
  $("startButton").style.opacity = 1;
  $("message").textContent = "Tap start for sound & show · turn volume up";
};
$("songInput").onchange = event => {
  const file = event.target.files[0];
  if (!file) return;
  songUrl = URL.createObjectURL(file);
  $("songName").textContent = file.name;
};
$("clearSongButton").onclick = () => {
  songUrl = null;
  $("songInput").value = "";
  $("songName").textContent = "No song selected";
};

$("startButton").onclick = async () => {
  $("message").textContent = "Building your show…";
  // Start the music right now (inside the tap) because phones only allow sound after a tap
  if (songUrl) {
    music.src = songUrl;
    setupAudioGraph();                       // connect the song to the recorder first (inside the tap)
    if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume();
    music.play().catch(() => {});
  }
  else { music.pause(); music.removeAttribute("src"); }
  await new Promise(resolve => setTimeout(resolve, 60));   // let the message appear first

  try {
    const img = await loadImage($("photoPreview").src);
    const photo = photoToPoints(img);
    if (!photo.xyz.length) throw new Error("no points");
    const letters = textToPoints($("nameInput").value.trim(), 0.22);
    if (show) show.stop();
    show = createShow(photo, letters);
    if (songUrl) music.currentTime = 0;                     // music starts together with the show
    $("setup").style.display = "none";
    $("controls").style.opacity = 1;
    $("pauseButton").textContent = "❚❚";
    $("message").textContent = "";
    if ($("autoRecord").checked) startRecording(true);       // records from the very first frame
  } catch (error) {
    $("message").textContent = "Could not use that photo — try another one.";
  }
};

