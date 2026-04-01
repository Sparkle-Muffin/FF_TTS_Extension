const MENU_ID = "speak-selected-text";
const PIPER_TTS_URL = "http://localhost:5000";
const MAX_CHUNK_CHARS = 220;
const ENGLISH_VOICE = "en_US-ryan-high";
const activeRequestsByTab = new Map();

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

  const tabId = tab.id;
  const text = (info.selectionText || "").trim();
  if (!text) {
    await notifyTab(tabId, "No text selected.");
    return;
  }

  // Cancel in-flight generation for this tab and reset player state.
  const requestId = Date.now().toString(36) + Math.random().toString(36).slice(2);
  activeRequestsByTab.set(tabId, requestId);
  await browser.tabs.sendMessage(tabId, { type: "STOP_TTS_PLAYBACK" }).catch(() => {});

  try {
    const chunks = splitTextIntoChunks(text, MAX_CHUNK_CHARS);
    await notifyTab(tabId, `Generating speech in ${chunks.length} parts...`);
    await browser.tabs.sendMessage(tabId, {
      type: "START_TTS_STREAM",
      payload: {
        totalChunks: chunks.length
      }
    });

    for (let i = 0; i < chunks.length; i += 1) {
      if (activeRequestsByTab.get(tabId) !== requestId) {
        return;
      }

      const arrayBuffer = await requestTtsAudio(chunks[i]);
      if (activeRequestsByTab.get(tabId) !== requestId) {
        return;
      }

      await browser.tabs.sendMessage(tabId, {
        type: "QUEUE_TTS_AUDIO_CHUNK",
        payload: {
          audioBuffer: arrayBuffer,
          chunkText: chunks[i]
        }
      });
    }

    if (activeRequestsByTab.get(tabId) === requestId) {
      await browser.tabs.sendMessage(tabId, { type: "TTS_STREAM_DONE" }).catch(() => {});
      activeRequestsByTab.delete(tabId);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error.";
    if (activeRequestsByTab.get(tabId) === requestId) {
      activeRequestsByTab.delete(tabId);
      await browser.tabs.sendMessage(tabId, { type: "TTS_STREAM_DONE" }).catch(() => {});
      await notifyTab(tabId, `TTS error: ${message}`);
    }
  }
});

browser.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === "CANCEL_TTS_STREAM" && sender.tab?.id) {
    activeRequestsByTab.delete(sender.tab.id);
  }
});

async function requestTtsAudio(text) {
  const language = detectLanguageHeuristic(text);
  const payload = language === "en"
    ? { text, voice: ENGLISH_VOICE }
    : { text };

  const response = await fetch(PIPER_TTS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`Server returned ${response.status}`);
  }

  return await response.arrayBuffer();
}

function detectLanguageHeuristic(text) {
  const normalized = (text || "").toLowerCase();
  if (!normalized.trim()) {
    return "pl";
  }

  const polishDiacriticsMatches = normalized.match(/[ąćęłńóśźż]/g);
  const polishDiacriticsCount = polishDiacriticsMatches ? polishDiacriticsMatches.length : 0;
  if (polishDiacriticsCount > 0) {
    return "pl";
  }

  const words = normalized.match(/[a-zA-Z]+/g) || [];
  if (words.length === 0) {
    return "pl";
  }

  const polishStopwords = new Set([
    "i", "w", "na", "że", "się", "nie", "to", "jest", "z", "do", "jak", "ale", "czy", "dla", "po"
  ]);
  const englishStopwords = new Set([
    "the", "and", "is", "are", "to", "of", "in", "that", "with", "for", "this", "you", "it", "on", "as"
  ]);

  let polishScore = 0;
  let englishScore = 0;
  for (const word of words) {
    if (polishStopwords.has(word)) {
      polishScore += 1;
    }
    if (englishStopwords.has(word)) {
      englishScore += 1;
    }
  }

  if (englishScore > polishScore) {
    return "en";
  }

  return "pl";
}

function splitTextIntoChunks(text, maxChunkChars) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return [];
  }

  const parts = normalized.split(/(?<=[.!?;:])\s+/);
  const chunks = [];
  let current = "";

  for (const part of parts) {
    if (part.length > maxChunkChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      chunks.push(...splitLongFragment(part, maxChunkChars));
      continue;
    }

    if (!current) {
      current = part;
      continue;
    }

    const candidate = `${current} ${part}`;
    if (candidate.length <= maxChunkChars) {
      current = candidate;
    } else {
      chunks.push(current);
      current = part;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function splitLongFragment(fragment, maxChunkChars) {
  const words = fragment.split(" ");
  const result = [];
  let current = "";

  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }

    const candidate = `${current} ${word}`;
    if (candidate.length <= maxChunkChars) {
      current = candidate;
    } else {
      result.push(current);
      current = word;
    }
  }

  if (current) {
    result.push(current);
  }

  return result;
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
