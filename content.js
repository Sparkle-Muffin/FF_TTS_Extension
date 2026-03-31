let activeAudio = null;
let activeAudioUrl = null;
let audioQueue = [];
let streamCompleted = false;
let isPlaying = false;

browser.runtime.onMessage.addListener((message) => {
  if (!message || typeof message !== "object") {
    return;
  }

  if (message.type === "QUEUE_TTS_AUDIO_CHUNK") {
    queueAudioChunk(message.payload?.audioBuffer);
    return;
  }

  if (message.type === "SHOW_TTS_MESSAGE") {
    showToast(message.payload?.message || "Unknown message.");
    return;
  }

  if (message.type === "TTS_STREAM_DONE") {
    streamCompleted = true;
    maybeFinishPlayback();
    return;
  }

  if (message.type === "STOP_TTS_PLAYBACK") {
    stopAndResetPlayback();
  }
});

function queueAudioChunk(audioBuffer) {
  if (!(audioBuffer instanceof ArrayBuffer)) {
    showToast("Invalid audio data.");
    return;
  }

  const blob = new Blob([audioBuffer], { type: "audio/wav" });
  const url = URL.createObjectURL(blob);
  audioQueue.push(url);
  streamCompleted = false;

  if (!isPlaying) {
    playNextFromQueue();
  }
}

function playNextFromQueue() {
  if (audioQueue.length === 0) {
    isPlaying = false;
    maybeFinishPlayback();
    return;
  }

  isPlaying = true;
  const url = audioQueue.shift();
  const audio = new Audio(url);
  activeAudio = audio;
  activeAudioUrl = url;

  audio.addEventListener("ended", () => {
    cleanupActiveAudioUrl();
    playNextFromQueue();
  });

  audio.addEventListener("error", () => {
    cleanupActiveAudioUrl();
    showToast("Could not play generated audio.");
    playNextFromQueue();
  });

  audio.play().catch(() => {
    cleanupActiveAudioUrl();
    showToast("Playback blocked by browser.");
    stopAndResetPlayback();
  });
}

function stopAndResetPlayback() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }

  cleanupActiveAudioUrl();

  for (const url of audioQueue) {
    URL.revokeObjectURL(url);
  }
  audioQueue = [];

  isPlaying = false;
  streamCompleted = false;
}

function cleanupActiveAudioUrl() {
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  activeAudio = null;
}

function maybeFinishPlayback() {
  if (streamCompleted && !isPlaying && audioQueue.length === 0) {
    streamCompleted = false;
  }
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.textContent = message;
  toast.style.position = "fixed";
  toast.style.bottom = "16px";
  toast.style.right = "16px";
  toast.style.maxWidth = "380px";
  toast.style.padding = "10px 12px";
  toast.style.background = "rgba(30, 30, 30, 0.92)";
  toast.style.color = "#fff";
  toast.style.font = "13px/1.4 sans-serif";
  toast.style.borderRadius = "8px";
  toast.style.zIndex = "2147483647";
  toast.style.boxShadow = "0 8px 20px rgba(0,0,0,0.25)";
  document.documentElement.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3000);
}
