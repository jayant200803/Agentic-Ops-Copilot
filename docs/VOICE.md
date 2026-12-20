# Voice mode — design (Phase 4, not yet implemented)

Leverages the STT/TTS background from production voice-AI work. The agent,
tools, and SSE stream are unchanged — voice is an I/O layer around them.

## Flow
```
Mic → STT → text → POST /api/chat (existing) → SSE tokens → TTS → speaker
                                   (approval_required surfaces as a spoken prompt;
                                     user says "approve" → POST /api/chat/resume
```

## Choices (free tier)
- **STT**: Groq Whisper (free, fast) for accuracy, or the browser Web Speech API
  for zero-infra prototyping.
- **TTS**: browser `SpeechSynthesis` (free, offline) to start; swap a hosted TTS
  for nicer voices later.

## What to build
1. `useVoice()` hook: capture mic → STT → feed text into the existing `send()`.
2. Speak streamed tokens: buffer into sentences, pass each to TTS as it arrives.
3. Voice approvals: when an `approval_required` event arrives, speak the proposed
   action and listen for "approve"/"reject" → call the existing `decide()`.

Nothing on the backend changes — the SSE contract already carries everything voice
needs. This is purely an additive frontend layer.
