// client/src/pages/Interview.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { speak, createRecognizer } from "../../utils/Speech.jsx";

const API_BASE = import.meta.env.VITE_API_BASE?.replace(/\/+$/, "") || "";

async function apiPost(path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
  return data;
}

export default function Interview({ userId = "guest" }) {
  // subject comes from /interview/:subject
  const { subject: subjectParam } = useParams();
  const subject = subjectParam ? decodeURIComponent(subjectParam) : "General";

  const [sessionId, setSessionId] = useState("");
  const [ended, setEnded] = useState(false);
  const [history, setHistory] = useState([]); // [{who:'interviewer'|'you', text}]
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");

  // STT
  const [listening, setListening] = useState(false);
  const recRef = useRef(null);

  useEffect(() => {
    recRef.current = createRecognizer({
      onResult: (t) => setAnswer((prev) => (prev ? prev + " " : "") + t),
      onEnd: () => setListening(false),
      onError: () => setListening(false),
    });
  }, []);

  const canStart = useMemo(() => !sessionId && !loading, [sessionId, loading]);
  const canSend = useMemo(
    () => !!sessionId && !ended && !thinking && answer.trim().length > 0,
    [sessionId, ended, thinking, answer]
  );
  const canEnd = useMemo(() => !!sessionId && !ended, [sessionId, ended]);

  async function handleStart() {
    setError("");
    setLoading(true);
    try {
      // Send subject to backend as "role" for now (swap to explicit subject later)
      const data = await apiPost("/api/start-interview", {
        userId,
        role: subject,
      });
      setSessionId(data.sessionId);
      setHistory([{ who: "interviewer", text: data.question || "" }]);
      // optional TTS for the first question
      speak(data.question || "");
    } catch (e) {
      setError(e.message || "Failed to start interview");
    } finally {
      setLoading(false);
    }
  }

  async function handleSend() {
    setThinking(true);
    setError("");
    try {
      const your = answer.trim();
      setHistory((h) => [...h, { who: "you", text: your }]);
      setAnswer("");

      const data = await apiPost("/api/answer", { sessionId, answer: your });
      const q = data.question || "";
      setHistory((h) => [...h, { who: "interviewer", text: q }]);
      setEnded(Boolean(data.ended));
      speak(q);
    } catch (e) {
      setError(e.message || "Failed to send answer");
    } finally {
      setThinking(false);
    }
  }

  async function handleEnd() {
    setError("");
    try {
      await apiPost("/api/end-interview", { sessionId });
      setEnded(true);
      setHistory((h) => [
        ...h,
        { who: "interviewer", text: "Interview complete." },
      ]);
    } catch (e) {
      setError(e.message || "Failed to end interview");
    }
  }

  function toggleListening() {
    const rec = recRef.current;
    if (!rec) return; // not supported
    if (listening) {
      try {
        rec.stop();
      } catch {}
      setListening(false);
    } else {
      setListening(true);
      try {
        rec.start();
      } catch {
        setListening(false);
      }
    }
  }

  return (
    <div>
      <h2 style={{ margin: "0 0 12px" }}>Interview — {subject}</h2>

      <div className="interview-shell">
        {/* LEFT: Interviewer panel */}
        <div className="panel">
          <div className="panel-header">Interviewer</div>
          <div className="panel-body">
            {history
              .filter((m) => m.who === "interviewer")
              .map((m, i) => (
                <div key={i} className="bubble">
                  {m.text}
                </div>
              ))}
          </div>
          <div className="row" style={{ padding: 12 }}>
            {!sessionId ? (
              <button
                className="primary"
                disabled={!canStart}
                onClick={handleStart}
              >
                {loading ? "Starting…" : "Start Interview"}
              </button>
            ) : (
              <button
                className="secondary"
                disabled={!canEnd}
                onClick={handleEnd}
              >
                End Interview
              </button>
            )}
          </div>
        </div>

        {/* RIGHT: You panel */}
        <div className="panel">
          <div className="panel-header">You</div>
          <div className="panel-body">
            {history
              .filter((m) => m.who === "you")
              .map((m, i) => (
                <div key={i} className="bubble you">
                  {m.text}
                </div>
              ))}
          </div>
          <div style={{ padding: 12 }}>
            <textarea
              className="textarea"
              placeholder={
                ended ? "Interview ended." : "Speak or type your answer…"
              }
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              disabled={!sessionId || ended || thinking}
            />
            <div className="row" style={{ marginTop: 8 }}>
              <button
                className="ghost"
                onClick={toggleListening}
                disabled={!sessionId || ended}
              >
                {listening ? "Stop Mic" : "Start Mic"}{" "}
                <span className="kbd">⌘/Ctrl + M</span>
              </button>
              <button
                className="primary"
                onClick={handleSend}
                disabled={!canSend}
              >
                {thinking ? "Sending…" : "Send Answer"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div
          className="card"
          style={{
            marginTop: 12,
            borderColor: "#fecaca",
            background: "#fff7ed",
          }}
        >
          <div style={{ color: "#991b1b" }}>{error}</div>
        </div>
      )}

      {ended && (
        <div className="card" style={{ marginTop: 12 }}>
          Interview ended. Go to <b>Past Interviews</b> to generate feedback or
          download a PDF.
        </div>
      )}
    </div>
  );
}
