const MENU_ID = "speak-selected-text";
const PIPER_TTS_URL = "http://localhost:5000";

browser.runtime.onInstalled.addListener(() => {
  browser.contextMenus.create({
    id: MENU_ID,
    title: "Speak selected text (Piper)",
    contexts: ["selection"]
  });
});

browser.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) {
    return;
  }

  const text = (info.selectionText || "").trim();
  if (!text) {
    await notifyTab(tab.id, "No text selected.");
    return;
  }

  try {
    const arrayBuffer = await requestTtsAudio(text);
    await browser.tabs.sendMessage(tab.id, {
      type: "PLAY_TTS_AUDIO",
      payload: {
        audioBuffer: arrayBuffer
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error.";
    await notifyTab(tab.id, `TTS error: ${message}`);
  }
});

async function requestTtsAudio(text) {
  const response = await fetch(PIPER_TTS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ text })
  });

  if (!response.ok) {
    throw new Error(`Server returned ${response.status}`);
  }

  return await response.arrayBuffer();
}

async function notifyTab(tabId, message) {
  try {
    await browser.tabs.sendMessage(tabId, {
      type: "SHOW_TTS_MESSAGE",
      payload: { message }
    });
  } catch (_) {
    // Ignore failures (for example when tab does not have content script yet).
  }
}
