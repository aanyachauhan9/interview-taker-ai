// server/server.js
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");

// 1) init
connectDB();
const app = express();
const port = process.env.PORT || 5001;
const CLIENT_URL = process.env.FRONTEND_URL || "http://localhost:5173";

// 2) middleware
app.use(express.json({ limit: "1mb" }));
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (
        origin.startsWith("http://localhost:") ||
        origin.startsWith("http://127.0.0.1:") ||
        origin === CLIENT_URL
      )
        return cb(null, true);
      cb(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);
app.options("*", cors());

// 3) health first (optional)
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

// 4) routes (AFTER app is defined)
app.use("/api", require("./routes/interviewRoutes"));

// 5) start
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
  console.log(`CORS allowed for ${CLIENT_URL}`);
});
