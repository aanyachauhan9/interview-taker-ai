// client/src/pages/Landing.jsx
import React from "react";
import { Link } from "react-router-dom";

export default function Landing() {
  return (
    <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
      <h1 style={{ marginBottom: 12 }}>Interview Taker AI</h1>
      <p
        style={{
          color: "#6b7280",
          marginBottom: 24,
          maxWidth: 500,
          marginInline: "auto",
        }}
      >
        Practice subject-wise mock interviews in a realistic interface. Get
        instant feedback, download session reports, and track your progress.
      </p>
      <Link
        to="/subjects"
        className="primary"
        style={{ padding: "10px 20px", display: "inline-block" }}
      >
        Start Interview
      </Link>
    </div>
  );
}
