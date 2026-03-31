let activeAudio = null;

browser.runtime.onMessage.addListener((message) => {
  if (!message || typeof message !== "object") {
    return;
  }

  if (message.type === "PLAY_TTS_AUDIO") {
    playAudioFromBuffer(message.payload?.audioBuffer);
    return;
  }

  if (message.type === "SHOW_TTS_MESSAGE") {
    showToast(message.payload?.message || "Unknown message.");
  }
});

function playAudioFromBuffer(audioBuffer) {
  if (!(audioBuffer instanceof ArrayBuffer)) {
    showToast("Invalid audio data.");
    return;
  }

  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }

  const blob = new Blob([audioBuffer], { type: "audio/wav" });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  activeAudio = audio;

  audio.addEventListener("ended", () => {
    URL.revokeObjectURL(url);
    if (activeAudio === audio) {
      activeAudio = null;
    }
  });

  audio.addEventListener("error", () => {
    URL.revokeObjectURL(url);
    if (activeAudio === audio) {
      activeAudio = null;
    }
    showToast("Could not play generated audio.");
  });

  audio.play().catch(() => {
    URL.revokeObjectURL(url);
    if (activeAudio === audio) {
      activeAudio = null;
    }
    showToast("Playback blocked by browser.");
  });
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
