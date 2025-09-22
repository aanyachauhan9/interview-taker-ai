// client/src/pages/Feedback.jsx
import React, { useEffect, useMemo, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE?.replace(/\/+$/, "") || "";

async function apiGet(path) {
  const res = await fetch(`${API_BASE}${path}`, { credentials: "include" });
  return res;
}
async function apiPost(path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body || {}),
  });
  return res;
}

export default function Feedback({ sessionId: sessionIdProp }) {
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(false);
  const [gen, setGen] = useState(false);
  const [error, setError] = useState("");
  const [cached, setCached] = useState(false);

  const sessionId = useMemo(() => sessionIdProp, [sessionIdProp]);

  useEffect(() => {
    let dead = false;
    (async () => {
      if (!sessionId) return;
      setLoading(true);
      setError("");
      try {
        const res = await apiGet(`/api/interviews/${sessionId}/feedback`);
        if (res.status === 404) {
          if (!dead) {
            setFeedback("");
            setCached(false);
          }
        } else if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || `Error ${res.status}`);
        } else {
          const data = await res.json();
          if (!dead) {
            setFeedback(data.feedback || "");
            setCached(Boolean(data.cached));
          }
        }
      } catch (e) {
        if (!dead) setError(e.message || "Failed to load feedback");
      } finally {
        if (!dead) setLoading(false);
      }
    })();
    return () => {
      dead = true;
    };
  }, [sessionId]);

  async function generate(force = false) {
    if (!sessionId) return;
    setGen(true);
    setError("");
    setCached(false);
    try {
      const res = await apiPost(`/api/interviews/${sessionId}/feedback`, {
        force,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
      setFeedback(data.feedback || "");
      setCached(Boolean(data.cached));
    } catch (e) {
      setError(e.message || "Failed to generate feedback");
    } finally {
      setGen(false);
    }
  }

  function pdf() {
    if (!sessionId) return;
    window.open(
      `${API_BASE}/api/interviews/${sessionId}/pdf`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  if (!sessionId) {
    return <div className="card">No session selected.</div>;
  }

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h3 style={{ margin: 0 }}>Feedback</h3>
        <code style={{ fontSize: 12, color: "#6b7280" }}>
          session: {sessionId}
        </code>
      </div>

      {error && <div style={{ color: "#b91c1c", marginTop: 8 }}>{error}</div>}

      {loading ? (
        <div style={{ color: "#6b7280", marginTop: 8 }}>Loading…</div>
      ) : feedback ? (
        <>
          <pre style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{feedback}</pre>
          <div
            className="row"
            style={{ marginTop: 8, gap: 8, alignItems: "center" }}
          >
            <button
              className="secondary"
              onClick={() => navigator.clipboard.writeText(feedback)}
            >
              Copy
            </button>
            <button className="secondary" onClick={pdf}>
              Download PDF
            </button>
            <button
              className="primary"
              onClick={() => generate(true)}
              disabled={gen}
            >
              {gen ? "Regenerating…" : "Regenerate"}
            </button>
            {cached && (
              <span className="tag" style={{ fontSize: 12 }}>
                cached
              </span>
            )}
          </div>
        </>
      ) : (
        <>
          <p style={{ color: "#6b7280", marginTop: 8 }}>
            No feedback yet. Generate it when you’re ready.
          </p>
          <button
            className="primary"
            onClick={() => generate(false)}
            disabled={gen}
          >
            {gen ? "Generating…" : "Generate Feedback"}
          </button>
        </>
      )}
    </div>
  );
}
