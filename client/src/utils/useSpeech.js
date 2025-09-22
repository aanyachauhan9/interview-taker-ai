// client/src/utils/useSpeech.js
//
// A tiny hook around the Web Speech API that:
// - Buffers interim results (doesn't spam your text area).
// - Appends ONLY finalized chunks to your transcript.
// - Collapses duplicate/stuttered words: "I I don't don't" -> "I don't".
// - Gives you start/stop/reset plus a clean "onFinal" callback.
//
// Usage:
// const stt = useSpeech({ onFinal: (text) => setAnswer(a => (a ? a + " " : "") + text) });
// stt.start(); stt.stop();

import { useCallback, useEffect, useRef, useState } from "react";

/** Collapse adjacent duplicate tokens (case-insensitive). Also collapses duplicate bigrams. */
export function collapseRepeats(raw) {
  const text = (raw || "").replace(/\s+/g, " ").trim();
  if (!text) return "";

  const tokens = text.split(" ");
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const prev = out[out.length - 1];
    // collapse single-token repeats: "know know" -> "know"
    if (
      prev &&
      prev.localeCompare(t, undefined, { sensitivity: "accent" }) === 0
    )
      continue;

    // collapse bigram repeats: "dont know dont know" -> "dont know"
    if (out.length >= 2 && i + 1 < tokens.length) {
      const a1 = out[out.length - 2],
        a2 = out[out.length - 1];
      const b1 = tokens[i],
        b2 = tokens[i + 1];
      const sameBigram =
        a1 &&
        a2 &&
        a1.localeCompare(b1, undefined, { sensitivity: "accent" }) === 0 &&
        a2.localeCompare(b2, undefined, { sensitivity: "accent" }) === 0;
      if (sameBigram) {
        // Skip the two upcoming tokens that repeat the last bigram
        i++; // extra increment to skip b2
        continue;
      }
    }
    out.push(t);
  }
  return out.join(" ");
}

function getRecognition() {
  const SR =
    (typeof window !== "undefined" &&
      (window.SpeechRecognition || window.webkitSpeechRecognition)) ||
    null;
  return SR ? new SR() : null;
}

export function useSpeech({
  lang = "en-US",
  interim = true,
  continuous = true,
  onFinal, // function(finalChunkText)
  onStart,
  onStop,
  onError,
} = {}) {
  const recRef = useRef(null);
  const startedRef = useRef(false);
  const interimRef = useRef(""); // current interim buffer
  const lastFinalTokensRef = useRef([]); // for cross-boundary de-dup
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const [supported, setSupported] = useState(false);
  const [interimText, setInterimText] = useState("");

  // init recognizer
  useEffect(() => {
    const rec = getRecognition();
    if (!rec) {
      setSupported(false);
      setError("Speech Recognition not supported in this browser.");
      return;
    }
    setSupported(true);
    rec.lang = lang;
    rec.interimResults = interim;
    rec.continuous = continuous;

    rec.onstart = () => {
      startedRef.current = true;
      setListening(true);
      onStart && onStart();
    };
    rec.onend = () => {
      startedRef.current = false;
      setListening(false);
      setInterimText("");
      interimRef.current = "";
      onStop && onStop();
    };
    rec.onerror = (e) => {
      setError(e?.error || "speech-error");
      onError && onError(e);
    };
    rec.onresult = (evt) => {
      let interimBuf = "";
      for (let i = evt.resultIndex; i < evt.results.length; i++) {
        const res = evt.results[i];
        const txt = (res[0]?.transcript || "").trim();
        if (!txt) continue;

        if (res.isFinal) {
          // finalize: de-dup against previous final tokens
          const cleaned = collapseRepeats(txt);
          // also avoid repeating the boundary token: [... prevLast, cleanedFirst ...]
          const finalTokens = cleaned.split(" ");
          if (lastFinalTokensRef.current.length && finalTokens.length) {
            const prevLast =
              lastFinalTokensRef.current[lastFinalTokensRef.current.length - 1];
            const first = finalTokens[0];
            if (
              prevLast &&
              prevLast.localeCompare(first, undefined, {
                sensitivity: "accent",
              }) === 0
            ) {
              finalTokens.shift();
            }
          }
          const finalChunk = collapseRepeats(finalTokens.join(" ")).trim();
          if (finalChunk) {
            // update lastFinalTokens cache
            lastFinalTokensRef.current.push(...finalChunk.split(" "));
            // cap cache size (avoid unbounded growth)
            if (lastFinalTokensRef.current.length > 200) {
              lastFinalTokensRef.current =
                lastFinalTokensRef.current.slice(-100);
            }
            onFinal && onFinal(finalChunk);
          }
        } else {
          // keep interim separate; don't append to final output
          interimBuf += (interimBuf ? " " : "") + txt;
        }
      }
      interimRef.current = interimBuf;
      setInterimText(collapseRepeats(interimBuf));
    };

    recRef.current = rec;
    return () => {
      try {
        rec.stop();
      } catch {}
      recRef.current = null;
    };
  }, [lang, interim, continuous, onFinal, onStart, onStop, onError]);

  const start = useCallback(() => {
    const rec = recRef.current;
    if (!rec || startedRef.current) return;
    setError("");
    try {
      rec.start();
    } catch (e) {
      setError(e?.message || "start-failed");
    }
  }, []);

  const stop = useCallback(() => {
    const rec = recRef.current;
    if (!rec || !startedRef.current) return;
    try {
      rec.stop();
    } catch (e) {}
  }, []);

  const reset = useCallback(() => {
    lastFinalTokensRef.current = [];
    interimRef.current = "";
    setInterimText("");
  }, []);

  return {
    supported,
    error,
    listening,
    interimText, // live preview (deduped)
    start,
    stop,
    reset,
  };
}

// ---------- Back-compat tiny wrapper (if old code expects createRecognizer) ----------
export function createRecognizer({
  onResult,
  onEnd,
  onError,
  lang = "en-US",
} = {}) {
  // emulate the old API used in your Interview.jsx
  const rec = getRecognition();
  if (!rec) return null;
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = true;

  let lastFinalTokens = [];

  rec.onresult = (evt) => {
    for (let i = evt.resultIndex; i < evt.results.length; i++) {
      const r = evt.results[i];
      const txt = collapseRepeats(r[0]?.transcript || "");
      if (!txt) continue;
      if (r.isFinal) {
        // cross-boundary de-dup
        const toks = txt.split(" ");
        if (lastFinalTokens.length && toks.length) {
          const prevLast = lastFinalTokens[lastFinalTokens.length - 1];
          if (
            prevLast.localeCompare(toks[0], undefined, {
              sensitivity: "accent",
            }) === 0
          ) {
            toks.shift();
          }
        }
        const chunk = collapseRepeats(toks.join(" "));
        if (chunk) {
          lastFinalTokens.push(...chunk.split(" "));
          if (typeof onResult === "function") onResult(chunk);
        }
      }
    }
  };
  rec.onend = () => onEnd && onEnd();
  rec.onerror = (e) => onError && onError(e);

  return {
    start: () => {
      try {
        rec.start();
      } catch {}
    },
    stop: () => {
      try {
        rec.stop();
      } catch {}
    },
  };
}
