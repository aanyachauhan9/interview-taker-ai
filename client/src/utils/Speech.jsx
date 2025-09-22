// client/src/utils/Speech.jsx
// Unifies STT (speech-to-text) and TTS (text-to-speech) utilities.
// Re-exports to keep existing imports simple.
//
// STT:
//   - useSpeech({ onFinal }) hook: buffers interim, emits clean finalized chunks
//   - createRecognizer(...)  : back-compat wrapper used by your Interview.jsx
//   - collapseRepeats(text)  : utility to sanitize repeated tokens
//
// TTS:
//   - speak(text, opts)      : interrupts by default to avoid overlap/stutter
//   - stopSpeaking()
//   - isSpeaking()
//   - getVoices()

export { useSpeech, createRecognizer, collapseRepeats } from "./useSpeech";

export { speak, stopSpeaking, isSpeaking, getVoices } from "./tts";
