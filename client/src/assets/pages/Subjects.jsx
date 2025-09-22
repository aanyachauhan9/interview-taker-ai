// client/src/pages/Subjects.jsx
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

const SUBJECTS = [
  "DBMS",
  "Operating Systems",
  "Computer Networks",
  "Data Structures & Algorithms",
  "OOP",
  "System Design",
  "Web Basics",
];

export default function Subjects() {
  const nav = useNavigate();
  const [custom, setCustom] = useState("");

  function start(subject) {
    const s = subject || custom.trim();
    if (!s) return;
    // use route param to match /interview/:subject
    nav(`/interview/${encodeURIComponent(s)}`);
  }

  return (
    <div>
      <h2 style={{ margin: "0 0 12px" }}>Pick a subject</h2>
      <div className="grid grid-3">
        {SUBJECTS.map((s) => (
          <div key={s} className="card">
            <h3>{s}</h3>
            <button className="primary" onClick={() => start(s)}>
              Start
            </button>
          </div>
        ))}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Custom subject</h3>
        <div className="row">
          <input
            className="input"
            placeholder="e.g., Distributed Systems"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
          <button className="primary" onClick={() => start("")}>
            Start
          </button>
        </div>
      </div>
    </div>
  );
}
