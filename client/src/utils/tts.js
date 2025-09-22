// client/src/utils/tts.js
//
// A small, robust TTS helper on top of the Web Speech Synthesis API.
// - By default it INTERRUPTS the current utterance to prevent overlap/stutter.
// - Optionally enqueue with { enqueue: true }.
// - Smart voice picking by lang/name, with a stable fallback.
// - Promise-based: speak(text).then(...) resolves on end/error.
// - Safe no-op on unsupported browsers.

const synth =
  typeof window !== "undefined" && window.speechSynthesis
    ? window.speechSynthesis
    : null;

let voices = [];
let voicesReadyResolve;
const voicesReady = new Promise((res) => (voicesReadyResolve = res));

function loadVoicesOnce() {
  if (!synth) {
    voicesReadyResolve([]);
    return;
  }
  const tryLoad = () => {
    voices = synth.getVoices ? synth.getVoices() || [] : [];
    if (voices.length > 0) voicesReadyResolve(voices);
  };
  tryLoad();
  // Some browsers load voices async
  if (typeof window !== "undefined") {
    window.speechSynthesis?.addEventListener?.("voiceschanged", tryLoad);
  }
}
loadVoicesOnce();

function pickVoice({ voiceHint, lang = "en-US" } = {}) {
  if (!voices || voices.length === 0) return null;

  // 1) Exact name match
  if (voiceHint) {
    const byName = voices.find(
      (v) => v.name.toLowerCase() === String(voiceHint).toLowerCase()
    );
    if (byName) return byName;
  }

  // 2) Language match (startsWith to allow en-US, en-GB, etc.)
  const langMatch =
    voices.find((v) =>
      (v.lang || "").toLowerCase().startsWith(lang.toLowerCase())
    ) || null;
  if (langMatch) return langMatch;

  // 3) Fallback: first English-ish
  const en =
    voices.find((v) => (v.lang || "").toLowerCase().startsWith("en")) || null;
  if (en) return en;

  // 4) Whatever’s first
  return voices[0] || null;
}

let currentUtterance = null;
let queue = [];

/**
 * Speak some text.
 * @param {string} text
 * @param {object} opts
 *  - enqueue: boolean (default false) — if false, interrupts current speech
 *  - voiceHint: string — prefer a specific voice name
 *  - lang: string — ISO BCP-47, default 'en-US'
 *  - rate: number — 0.1..10 (default 1)
 *  - pitch: number — 0..2 (default 1)
 *  - volume: number — 0..1 (default 1)
 *  - onBoundary: (charIndex, name) => void
 * @returns {Promise<void>}
 */
export async function speak(
  text,
  {
    enqueue = false,
    voiceHint,
    lang = "en-US",
    rate = 1,
    pitch = 1,
    volume = 1,
    onBoundary,
  } = {}
) {
  if (!synth) {
    // Unsupported browser: just resolve to keep app logic simple.
    return Promise.resolve();
  }

  const normalized = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return Promise.resolve();

  await voicesReady;

  // Interrupt by default to avoid overlap/stutter
  if (!enqueue) {
    try {
      synth.cancel();
      currentUtterance = null;
      queue = [];
    } catch {}
  }

  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(normalized);
    const v = pickVoice({ voiceHint, lang });
    if (v) u.voice = v;
    u.lang = lang;
    u.rate = rate;
    u.pitch = pitch;
    u.volume = volume;

    u.onend = () => {
      if (currentUtterance === u) currentUtterance = null;
      resolve();
      // If there’s a queue, play next
      if (queue.length > 0) {
        const next = queue.shift();
        synth.speak(next);
        currentUtterance = next;
      }
    };
    u.onerror = () => {
      if (currentUtterance === u) currentUtterance = null;
      resolve(); // Resolve anyway to avoid hanging callers
      // Try next in queue if any
      if (queue.length > 0) {
        const next = queue.shift();
        synth.speak(next);
        currentUtterance = next;
      }
    };
    if (typeof onBoundary === "function") {
      u.onboundary = (e) => onBoundary(e.charIndex, e.name);
    }

    if (enqueue && currentUtterance) {
      queue.push(u);
    } else {
      try {
        synth.speak(u);
        currentUtterance = u;
      } catch {
        resolve();
      }
    }
  });
}

/** Stop any current/queued speech immediately. */
export function stopSpeaking() {
  if (!synth) return;
  try {
    synth.cancel();
  } catch {}
  currentUtterance = null;
  queue = [];
}

/** True if something is currently speaking. */
export function isSpeaking() {
  return !!(synth && synth.speaking);
}

/** List available voices once loaded. */
export async function getVoices() {
  await voicesReady;
  return voices.slice();
}
