// server/controllers/interviewController.js
const { nanoid } = require("nanoid");
const { getFlashModel } = require("../services/gemini");
const { sessions, trimHistoryKeepSeed } = require("../services/sessionStore");
const { buildFeedbackPdf } = require("../utils/pdf");
const Interview = require("../models/Interview");

// ---------- Start Interview (persists to Mongo + mirrors in-memory) ----------
exports.startInterview = async (req, res) => {
  try {
    const { userId = "guest", role = "SWE" } = req.body || {};
    const sessionId = nanoid(10);
    const flashModel = getFlashModel();

    // seed instruction stays as the first turn forever
    const seedInstruction = `You are a calm, realistic interviewer for a ${role} role.
- Ask one question at a time.
- If the answer is incomplete, ask a follow-up.
- Do not provide solutions.
- Limit the interview to 5 questions.
- After the last answer, say: "Interview complete." Do not give feedback yet.`;

    const initialHistory = [{ role: "user", parts: [{ text: seedInstruction }] }];

    // Ask Gemini for the first question
    const chat = flashModel.startChat({
      history: initialHistory,
      generationConfig: { maxOutputTokens: 256 },
    });

    const result = await chat.sendMessage("Begin interview");
    const question =
      result?.response?.text?.() ||
      "Let's begin. Tell me about a recent project you're proud of.";

    const history = [
      ...initialHistory,
      { role: "model", parts: [{ text: question }] },
    ];

    // 1) Persist in Mongo
    await Interview.create({
      sessionId,
      userId,
      role,
      history,
      feedback: null,
      ended: false,
      createdAt: new Date(),
    });

    // 2) Mirror in in-memory cache so other endpoints keep working
    sessions[sessionId] = {
      history: [...history],
      userId,
      role,
      feedback: null,
      ended: false,
      createdAt: new Date().toISOString(),
    };

    return res.json({ sessionId, question, ended: false });
  } catch (e) {
    console.error("Error starting interview (Mongo):", e);
    return res.status(500).json({ error: "Failed to start interview" });
  }
};

// ---------- Answer (next Q) — Mongo + cache ----------
exports.answer = async (req, res) => {
  try {
    const { sessionId, answer } = req.body || {};
    const text = String(answer || "").trim();
    if (!sessionId) return res.status(400).json({ error: "sessionId required" });
    if (!text) return res.status(400).json({ error: "Answer text is required" });

    // 1) Load from Mongo (source of truth)
    let doc = await Interview.findOne({ sessionId }).lean();
    if (!doc) return res.status(404).json({ error: "Session not found" });
    if (doc.ended) return res.json({ question: "Interview already ended.", ended: true });

    // 2) Compose history: prefer Mongo, but include cache seed if needed
    let history = Array.isArray(doc.history) ? [...doc.history] : [];
    history.push({ role: "user", parts: [{ text }] });

    // Keep seed + last N turns short
    history = trimHistoryKeepSeed(history, 10);

    // 3) Ask Gemini for the next turn
    const flashModel = getFlashModel();
    const chat = flashModel.startChat({
      history,
      generationConfig: { maxOutputTokens: 256 },
    });

    const result = await chat.sendMessage(
      "Ask the next interview question or a brief follow-up. If this was the 5th question, say only: 'Interview complete.'"
    );

    const modelText =
      result?.response?.text?.() ||
      "Could you elaborate on the main trade-offs you considered?";

    history.push({ role: "model", parts: [{ text: modelText }] });

    const ended = /interview complete\.?$/i.test(modelText.trim());

    // 4) Persist back to Mongo
    await Interview.updateOne(
      { sessionId },
      { $set: { history, ended } }
    );

    // 5) Mirror to in-memory cache so other endpoints keep working
    const cached = sessions[sessionId] || {
      userId: doc.userId,
      role: doc.role,
      createdAt: (doc.createdAt || new Date()).toISOString(),
      feedback: doc.feedback || null,
    };
    cached.history = history;
    cached.ended = ended;
    sessions[sessionId] = cached;

    return res.json({ question: modelText, ended });
  } catch (e) {
    console.error("Error in /api/answer (Mongo):", e);
    return res.status(500).json({ error: "Failed to continue interview" });
  }
};


// ---------- End Interview — Mongo + cache ----------
exports.endInterview = async (req, res) => {
  try {
    const { sessionId } = req.body || {};
    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    // 1) Mark ended in Mongo (source of truth)
    const updated = await Interview.findOneAndUpdate(
      { sessionId },
      { $set: { ended: true } },
      { new: true, lean: true }
    );
    if (!updated) return res.status(404).json({ error: "Session not found" });

    // 2) Mirror to in-memory cache
    const cached = sessions[sessionId] || {
      userId: updated.userId,
      role: updated.role,
      history: Array.isArray(updated.history) ? updated.history : [],
      feedback: updated.feedback || null,
      createdAt: (updated.createdAt || new Date()).toISOString(),
    };
    cached.ended = true;
    sessions[sessionId] = cached;

    return res.json({
      message: "Interview ended. Generate feedback from Past Interviews page.",
      feedback: null,
    });
  } catch (e) {
    console.error("Error ending interview (Mongo):", e);
    return res.status(500).json({ error: "Failed to end interview" });
  }
};


// ---------- List Past Interviews — Mongo + cache ----------
exports.listByUser = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!userId) return res.status(400).json({ error: "userId required" });

    // 1) Fetch from Mongo
    const docs = await Interview.find({ userId })
      .sort({ createdAt: -1 })
      .select("sessionId role ended feedback createdAt")
      .lean();

    // 2) Map Mongo docs into the shape your frontend expects
    const past = docs.map((d) => ({
      sessionId: d.sessionId,
      role: d.role,
      ended: Boolean(d.ended),
      hasFeedback: Boolean(d.feedback),
      createdAt: d.createdAt,
    }));

    // 3) Merge with any still-running sessions that exist only in cache
    const cachedOnly = Object.entries(sessions)
      .filter(([id, s]) => s.userId === userId && !past.find((p) => p.sessionId === id))
      .map(([id, s]) => ({
        sessionId: id,
        role: s.role,
        ended: Boolean(s.ended),
        hasFeedback: Boolean(s.feedback),
        createdAt: s.createdAt,
      }));

    return res.json([...past, ...cachedOnly]);
  } catch (e) {
    console.error("Error listing interviews (Mongo):", e);
    return res.status(500).json({ error: "Failed to list interviews" });
  }
};


// ---------- Generate Feedback — Mongo + cache ----------
exports.generateFeedback = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { force = false } = req.body || {};
    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    // 1) Load session from Mongo (source of truth)
    const doc = await Interview.findOne({ sessionId }).lean();
    if (!doc) return res.status(404).json({ error: "Session not found" });
    if (!doc.ended) return res.status(400).json({ error: "Interview not ended yet" });

    // Serve cached unless force
    if (doc.feedback && !force) {
      // mirror into cache for consistency
      const cached = sessions[sessionId] || {
        userId: doc.userId,
        role: doc.role,
        history: Array.isArray(doc.history) ? doc.history : [],
        ended: !!doc.ended,
        createdAt: (doc.createdAt || new Date()).toISOString(),
      };
      cached.feedback = doc.feedback;
      sessions[sessionId] = cached;
      return res.json({ feedback: doc.feedback, cached: true });
    }

    // 2) Build prompt from transcript
    const transcript = (doc.history || [])
      .map(h => `${h.role}: ${h.parts?.[0]?.text ?? ""}`)
      .join("\n");

    const prompt = `
You are an interview evaluator. The candidate interviewed for a ${doc.role} role.
Conversation transcript:
${transcript}

Produce structured feedback (<= 300 words), NO chit-chat:
1) Strengths
2) Weaknesses
3) What to improve
4) How to improve (concrete steps)
`.trim();

    // 3) Call Gemini
    const flashModel = getFlashModel();
    const result = await flashModel.generateContent(prompt);
    const feedback = (result?.response?.text?.() || "").trim();
    if (!feedback) return res.status(502).json({ error: "Feedback generation failed" });

    // 4) Save to Mongo
    await Interview.updateOne({ sessionId }, { $set: { feedback } });

    // 5) Mirror to cache
    const cached = sessions[sessionId] || {
      userId: doc.userId,
      role: doc.role,
      history: Array.isArray(doc.history) ? doc.history : [],
      ended: !!doc.ended,
      createdAt: (doc.createdAt || new Date()).toISOString(),
    };
    cached.feedback = feedback;
    sessions[sessionId] = cached;

    return res.json({ feedback, cached: false });
  } catch (e) {
    console.error("Error generating feedback (Mongo):", e);
    return res.status(500).json({ error: "Failed to generate feedback" });
  }
};

// ---------- Get Feedback — Mongo + cache ----------
exports.getFeedback = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    const doc = await Interview.findOne({ sessionId })
      .select("feedback userId role history ended createdAt")
      .lean();

    if (!doc) return res.status(404).json({ error: "Session not found" });
    if (!doc.feedback) return res.status(404).json({ error: "No feedback found" });

    // keep cache in sync for the rest of the flow
    const cached = sessions[sessionId] || {
      userId: doc.userId,
      role: doc.role,
      history: Array.isArray(doc.history) ? doc.history : [],
      ended: !!doc.ended,
      createdAt: (doc.createdAt || new Date()).toISOString(),
    };
    cached.feedback = doc.feedback;
    sessions[sessionId] = cached;

    return res.json({ feedback: doc.feedback, cached: true });
  } catch (e) {
    console.error("Error fetching feedback (Mongo):", e);
    return res.status(500).json({ error: "Failed to load feedback" });
  }
};


// ---------- PDF — Mongo source of truth (mirrors cache) ----------
exports.getPdf = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    // 1) Load from Mongo
    const doc = await Interview.findOne({ sessionId })
      .select("sessionId userId role history feedback ended createdAt")
      .lean();

    if (!doc) return res.status(404).json({ error: "Session not found" });
    if (!doc.feedback) return res.status(404).json({ error: "No feedback found" });

    // 2) Prepare data for PDF
    const transcript = (doc.history || []).map((m, i) => ({
      n: i + 1,
      who: m.role === "user" ? "You" : "Interviewer",
      text: m.parts?.[0]?.text ?? "",
    }));

    const pdfBuffer = buildFeedbackPdf({
      sessionId: doc.sessionId,
      userId: doc.userId,
      role: doc.role,
      createdAt: doc.createdAt,
      ended: !!doc.ended,
      history: doc.history,     // pass raw history
      feedback: doc.feedback,
       });
    // 3) Mirror to cache (optional but keeps things consistent)
    const cached = sessions[sessionId] || {
      userId: doc.userId,
      role: doc.role,
      history: Array.isArray(doc.history) ? doc.history : [],
      ended: !!doc.ended,
      createdAt: (doc.createdAt || new Date()).toISOString(),
    };
    cached.feedback = doc.feedback;
    sessions[sessionId] = cached;

    // 4) Send PDF
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="interview-${sessionId}.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (e) {
    console.error("Error generating PDF (Mongo):", e);
    return res.status(500).json({ error: "Failed to generate PDF" });
  }
};
