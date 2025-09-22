// client/src/App.jsx
import "./styles.css"; // ← global styles
import React from "react";
import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";

import Landing from "./assets/pages/Landing.jsx";
import Subjects from "./assets/pages/Subjects.jsx";
import Interview from "./assets/pages/Interview.jsx";
import PastInterviews from "./assets/pages/PastInterviews.jsx";
import Feedback from "./assets/pages/Feedback.jsx";
// client/src/App.jsx


function NavBar() {
  return (
    <header className="navbar">
      <nav className="nav-inner" aria-label="Primary">
        <NavLink
          to="/"
          className={({ isActive }) => `brand ${isActive ? "active" : ""}`}
        >
          Interview Taker AI
        </NavLink>
        <div className="spacer" />
        <NavLink
          to="/subjects"
          className={({ isActive }) => `link ${isActive ? "active" : ""}`}
        >
          Subjects
        </NavLink>
        <NavLink
          to="/past"
          className={({ isActive }) => `link ${isActive ? "active" : ""}`}
        >
          Past Interviews
        </NavLink>
      </nav>
    </header>
  );
}

export default function App() {
  // in the future, replace with real user id (auth)
  const userId = "guest";

  return (
    <BrowserRouter>
      <NavBar />
      <div className="page">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/subjects" element={<Subjects />} />
          {/* subject-aware route */}
          <Route
            path="/interview/:subject"
            element={<Interview userId={userId} />}
          />
          <Route path="/past" element={<PastInterviews userId={userId} />} />
          <Route path="/feedback" element={<Feedback />} />
          <Route
            path="*"
            element={<div style={{ padding: 16 }}>Not Found</div>}
          />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
