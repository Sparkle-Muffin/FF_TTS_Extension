let activeAudio = null;
let activeAudioUrl = null;
let audioQueue = [];
let streamCompleted = false;
let isPlaying = false;
let playbackPaused = false;
let totalChunksExpected = 0;
let chunksCompleted = 0;
let streamChunkBuffers = [];
let streamChunkTexts = [];
let currentChunkText = "";

let playerContainer = null;
let progressFill = null;
let statusText = null;
let currentChunkTextEl = null;
let playButton = null;
let pauseButton = null;

browser.runtime.onMessage.addListener((message) => {
  if (!message || typeof message !== "object") {
    return;
  }

  if (message.type === "START_TTS_STREAM") {
    startNewStream(message.payload?.totalChunks);
    return;
  }

  if (message.type === "QUEUE_TTS_AUDIO_CHUNK") {
    queueAudioChunk(message.payload?.audioBuffer, message.payload?.chunkText);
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

function queueAudioChunk(audioBuffer, chunkText) {
  if (!(audioBuffer instanceof ArrayBuffer)) {
    showToast("Invalid audio data.");
    return;
  }

  const audioCopy = audioBuffer.slice(0);
  streamChunkBuffers.push(audioCopy);
  streamChunkTexts.push(typeof chunkText === "string" ? chunkText : "");
  const blob = new Blob([audioCopy], { type: "audio/wav" });
  const url = URL.createObjectURL(blob);
  audioQueue.push({
    url,
    chunkText: typeof chunkText === "string" ? chunkText : ""
  });
  streamCompleted = false;
  ensurePlayerUi();
  updatePlayerUi();

  if (!isPlaying && !playbackPaused) {
    playNextFromQueue();
  }
}

function playNextFromQueue() {
  if (playbackPaused) {
    isPlaying = false;
    updatePlayerUi();
    return;
  }

  if (audioQueue.length === 0) {
    isPlaying = false;
    updatePlayerUi();
    maybeFinishPlayback();
    return;
  }

  isPlaying = true;
  const nextChunk = audioQueue.shift();
  const url = nextChunk.url;
  const audio = new Audio(url);
  activeAudio = audio;
  activeAudioUrl = url;
  currentChunkText = nextChunk.chunkText || "";

  audio.addEventListener("ended", () => {
    chunksCompleted += 1;
    cleanupActiveAudioUrl();
    updatePlayerUi();
    playNextFromQueue();
  });

  audio.addEventListener("error", () => {
    cleanupActiveAudioUrl();
    showToast("Could not play generated audio.");
    updatePlayerUi();
    playNextFromQueue();
  });

  audio.addEventListener("timeupdate", () => {
    updatePlayerUi();
  });

  audio.addEventListener("pause", () => {
    updatePlayerUi();
  });

  audio.addEventListener("play", () => {
    updatePlayerUi();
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

  for (const item of audioQueue) {
    URL.revokeObjectURL(item.url);
  }
  audioQueue = [];

  isPlaying = false;
  streamCompleted = false;
  playbackPaused = false;
  totalChunksExpected = 0;
  chunksCompleted = 0;
  streamChunkBuffers = [];
  streamChunkTexts = [];
  currentChunkText = "";
  updatePlayerUi();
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
    playbackPaused = false;
    currentChunkText = "";
    updatePlayerUi();
  }
}

function startNewStream(totalChunks) {
  ensurePlayerUi();
  totalChunksExpected = Number.isFinite(totalChunks) ? totalChunks : 0;
  chunksCompleted = 0;
  streamCompleted = false;
  playbackPaused = false;
  streamChunkBuffers = [];
  streamChunkTexts = [];
  currentChunkText = "";
  updatePlayerUi();
}

function ensurePlayerUi() {
  if (playerContainer) {
    return;
  }

  playerContainer = document.createElement("div");
  playerContainer.style.position = "fixed";
  playerContainer.style.bottom = "16px";
  playerContainer.style.left = "16px";
  playerContainer.style.width = "320px";
  playerContainer.style.padding = "12px";
  playerContainer.style.background = "rgba(24, 24, 24, 0.95)";
  playerContainer.style.color = "#fff";
  playerContainer.style.borderRadius = "10px";
  playerContainer.style.boxShadow = "0 8px 20px rgba(0,0,0,0.25)";
  playerContainer.style.zIndex = "2147483647";
  playerContainer.style.font = "12px/1.4 sans-serif";
  playerContainer.style.display = "none";

  const headerRow = document.createElement("div");
  headerRow.style.display = "flex";
  headerRow.style.alignItems = "center";
  headerRow.style.justifyContent = "space-between";
  headerRow.style.marginBottom = "8px";

  const title = document.createElement("div");
  title.textContent = "Piper TTS";
  title.style.fontWeight = "700";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "Close");
  closeButton.style.padding = "0 6px";
  closeButton.style.minWidth = "28px";
  closeButton.style.height = "28px";
  closeButton.style.lineHeight = "1";
  closeButton.style.fontSize = "20px";
  closeButton.style.borderRadius = "6px";
  closeButton.style.border = "none";
  closeButton.style.background = "transparent";
  closeButton.style.color = "#ccc";
  closeButton.style.cursor = "pointer";
  closeButton.addEventListener("click", onClosePlayerClick);
  closeButton.addEventListener("mouseenter", () => {
    closeButton.style.color = "#fff";
    closeButton.style.background = "rgba(255,255,255,0.12)";
  });
  closeButton.addEventListener("mouseleave", () => {
    closeButton.style.color = "#ccc";
    closeButton.style.background = "transparent";
  });

  headerRow.appendChild(title);
  headerRow.appendChild(closeButton);

  const bar = document.createElement("div");
  bar.style.width = "100%";
  bar.style.height = "8px";
  bar.style.background = "rgba(255,255,255,0.25)";
  bar.style.borderRadius = "999px";
  bar.style.overflow = "hidden";
  bar.style.marginBottom = "8px";

  progressFill = document.createElement("div");
  progressFill.style.width = "0%";
  progressFill.style.height = "100%";
  progressFill.style.background = "#4aa3ff";
  bar.appendChild(progressFill);

  statusText = document.createElement("div");
  statusText.style.marginBottom = "8px";
  statusText.textContent = "Idle";

  currentChunkTextEl = document.createElement("div");
  currentChunkTextEl.style.marginBottom = "10px";
  currentChunkTextEl.style.padding = "8px 10px";
  currentChunkTextEl.style.borderRadius = "6px";
  currentChunkTextEl.style.background = "rgba(74, 163, 255, 0.2)";
  currentChunkTextEl.style.border = "1px solid rgba(74, 163, 255, 0.45)";
  currentChunkTextEl.style.maxHeight = "80px";
  currentChunkTextEl.style.overflow = "auto";
  currentChunkTextEl.style.whiteSpace = "normal";
  currentChunkTextEl.textContent = "";

  const controls = document.createElement("div");
  controls.style.display = "flex";
  controls.style.gap = "8px";

  playButton = document.createElement("button");
  playButton.type = "button";
  playButton.textContent = "Play";
  playButton.style.padding = "6px 10px";
  playButton.style.borderRadius = "6px";
  playButton.style.border = "none";
  playButton.style.cursor = "pointer";
  playButton.addEventListener("click", onPlayClick);

  pauseButton = document.createElement("button");
  pauseButton.type = "button";
  pauseButton.textContent = "Pause";
  pauseButton.style.padding = "6px 10px";
  pauseButton.style.borderRadius = "6px";
  pauseButton.style.border = "none";
  pauseButton.addEventListener("click", onPauseClick);

  controls.appendChild(playButton);
  controls.appendChild(pauseButton);

  playerContainer.appendChild(headerRow);
  playerContainer.appendChild(bar);
  playerContainer.appendChild(statusText);
  playerContainer.appendChild(currentChunkTextEl);
  playerContainer.appendChild(controls);

  document.documentElement.appendChild(playerContainer);
}

function onClosePlayerClick() {
  browser.runtime.sendMessage({ type: "CANCEL_TTS_STREAM" }).catch(() => {});
  stopAndResetPlayback();
}

function onPauseClick() {
  playbackPaused = true;
  if (activeAudio && !activeAudio.paused) {
    activeAudio.pause();
  }
  isPlaying = false;
  updatePlayerUi();
}

function onPlayClick() {
  playbackPaused = false;
  if (activeAudio && activeAudio.paused) {
    activeAudio.play().catch(() => {
      showToast("Playback blocked by browser.");
    });
    isPlaying = true;
    updatePlayerUi();
    return;
  }

  const finishedPlayback =
    streamCompleted &&
    !activeAudio &&
    audioQueue.length === 0 &&
    totalChunksExpected > 0 &&
    chunksCompleted >= totalChunksExpected;
  if (finishedPlayback) {
    chunksCompleted = 0;
    audioQueue = createQueueFromStoredChunks(streamChunkBuffers, streamChunkTexts);
    currentChunkText = "";
  }

  if (!isPlaying) {
    playNextFromQueue();
  }
  updatePlayerUi();
}

function updatePlayerUi() {
  if (!playerContainer || !progressFill || !statusText || !playButton || !pauseButton) {
    return;
  }

  const hasWork = totalChunksExpected > 0 || audioQueue.length > 0 || !!activeAudio || isPlaying;
  playerContainer.style.display = hasWork ? "block" : "none";
  if (!hasWork) {
    return;
  }

  const currentDuration = activeAudio && Number.isFinite(activeAudio.duration) ? activeAudio.duration : 0;
  const currentRatio = currentDuration > 0 && activeAudio ? activeAudio.currentTime / currentDuration : 0;
  const safeTotal = Math.max(1, totalChunksExpected || chunksCompleted + audioQueue.length + (activeAudio ? 1 : 0));
  const progress = Math.min(1, (chunksCompleted + currentRatio) / safeTotal);
  progressFill.style.width = `${Math.round(progress * 100)}%`;

  if (playbackPaused) {
    statusText.textContent = `Paused (${chunksCompleted}/${safeTotal} chunks played)`;
  } else if (isPlaying) {
    statusText.textContent = `Playing (${chunksCompleted + 1}/${safeTotal})`;
  } else if (streamCompleted && audioQueue.length === 0 && !activeAudio) {
    statusText.textContent = `Finished (${chunksCompleted}/${safeTotal})`;
  } else if (!streamCompleted && audioQueue.length === 0) {
    statusText.textContent = "Generating audio...";
  } else {
    statusText.textContent = `Buffered (${chunksCompleted}/${safeTotal})`;
  }

  if (currentChunkTextEl) {
    if (currentChunkText) {
      currentChunkTextEl.style.display = "block";
      currentChunkTextEl.textContent = currentChunkText;
    } else {
      currentChunkTextEl.style.display = "none";
      currentChunkTextEl.textContent = "";
    }
  }

  const audioIsPlaying = Boolean(activeAudio && !activeAudio.paused);
  const canResume =
    playbackPaused ||
    (activeAudio && activeAudio.paused) ||
    (!activeAudio && audioQueue.length > 0) ||
    (streamCompleted &&
      !activeAudio &&
      audioQueue.length === 0 &&
      totalChunksExpected > 0 &&
      chunksCompleted >= totalChunksExpected);
  const playDisabled = (audioIsPlaying && !playbackPaused) || !canResume;

  const pauseDisabled =
    playbackPaused ||
    !activeAudio ||
    (!audioIsPlaying && !isPlaying);

  setButtonDisabledAppearance(playButton, playDisabled);
  setButtonDisabledAppearance(pauseButton, pauseDisabled);
}

function createQueueFromStoredChunks(buffers, texts) {
  return buffers.map((buffer, index) => {
    const blob = new Blob([buffer], { type: "audio/wav" });
    return {
      url: URL.createObjectURL(blob),
      chunkText: texts[index] || ""
    };
  });
}

function setButtonDisabledAppearance(button, disabled) {
  button.disabled = disabled;
  if (disabled) {
    button.style.opacity = "0.45";
    button.style.cursor = "not-allowed";
    button.style.background = "#3a3a3a";
    button.style.color = "#888";
  } else {
    button.style.opacity = "1";
    button.style.cursor = "pointer";
    button.style.background = "#e8e8e8";
    button.style.color = "#111";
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
