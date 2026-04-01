# Firefox TTS Extension

This extension converts selected text on a webpage to speech and plays it in-page.

## Important requirement

This extension **requires Piper HTTP API** running on `http://localhost:5000`.
Without Piper HTTP API, the extension will not work.

Piper HTTP API docs:
https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/API_HTTP.md

## Language support

- Currently supported languages: **Polish (PL)** and **English (EN)**.
- The extension automatically uses:
  - PL voice flow for Polish text
  - EN voice flow with `voice: "en_US-ryan-high"` for English text

## Required Piper voices

Install these voices in Piper HTTP API:

- `pl_PL-darkman-medium` (required for Polish)
- `en_US-ryan-high` (required for English)

## Quick start (temporary load in Firefox)

1. Open:
   `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on**.
3. Select `manifest.json` from this project.
4. Make sure Piper HTTP API is running on port `5000`.
