// server/models/Interview.js
const mongoose = require("mongoose");

const partSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["user", "model"], required: true },
    parts: { type: [partSchema], default: [] },
  },
  { _id: false }
);

const interviewSchema = new mongoose.Schema(
  {
    sessionId: { type: String, unique: true, index: true },
    userId: { type: String, required: true },
    role: { type: String, default: "General" },
    history: { type: [messageSchema], default: [] },
    feedback: { type: String, default: null },
    ended: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "interviews" }
);

module.exports = mongoose.model("Interview", interviewSchema);
