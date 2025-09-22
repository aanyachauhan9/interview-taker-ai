// client/src/pages/PastInterviews.jsx
import React, { useEffect, useState, useCallback } from "react";
import Feedback from "./Feedback";

const API_BASE = import.meta.env.VITE_API_BASE?.replace(/\/+$/, "") || "";

async function apiGet(path) {
  const res = await fetch(`${API_BASE}${path}`, { credentials: "include" });
  return res;
}

export default function PastInterviews({ userId = "guest" }) {
  const [sessions, setSessions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await apiGet(`/api/interviews/${userId}`);
      const data = await res.json().catch(() => []);
      if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
      // Expecting array like: [{ sessionId, role, ended, hasFeedback }]
      setSessions(Array.isArray(data) ? data : []);
    } catch (e) {
      setErr(e.message || "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let dead = false;
    (async () => {
      await load();
    })();
    return () => {
      dead = true; /* noop guard if you add async listeners later */
    };
  }, [load]);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <h2 style={{ margin: "0 0 12px" }}>Past Interviews</h2>
        <button
          className="ghost"
          onClick={load}
          disabled={loading}
          aria-label="Reload sessions"
        >
          {loading ? "Refreshing…" : "Reload"}
        </button>
      </div>

      {loading && <div className="card">Loading…</div>}

      {err && (
        <div
          className="card"
          style={{ borderColor: "#fecaca", background: "#fff7ed" }}
        >
          {err}
        </div>
      )}

      {!loading && !err && sessions.length === 0 && (
        <div className="card">No interviews yet.</div>
      )}

      <div className="grid" style={{ marginTop: 12 }}>
        {sessions.map((s) => {
          const id = s.sessionId || s.id || "";
          const role = s.role || s.subject || "General";
          const ended = Boolean(s.ended);
          const hasFeedback = Boolean(s.hasFeedback);
          return (
            <div className="card" key={id}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{role}</div>
                  <div style={{ fontSize: 12, color: "#6b7280" }}>
                    Session: {id || "—"}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="tag">{ended ? "Ended" : "Ongoing"}</span>
                  {hasFeedback && <span className="tag">Feedback ready</span>}
                </div>
              </div>

              <div className="row" style={{ marginTop: 8, gap: 8 }}>
                <button
                  className="primary"
                  onClick={() => setSelected(id)}
                  disabled={!id}
                >
                  Open Feedback
                </button>

                <a
                  className="secondary"
                  href={`${API_BASE}/api/interviews/${id}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                  aria-disabled={!id}
                  onClick={(e) => {
                    if (!id) e.preventDefault();
                  }}
                >
                  PDF
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {selected && (
        <div className="card" style={{ marginTop: 16 }}>
          <div
            className="row"
            style={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <div style={{ fontWeight: 600 }}>Feedback</div>
            <button className="ghost" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          <div style={{ marginTop: 8 }}>
            <Feedback sessionId={selected} />
          </div>
        </div>
      )}
    </div>
  );
}
