// server/services/gemini.js
const { GoogleGenerativeAI } = require("@google/generative-ai");

let flashModel = null;

function getFlashModel() {
  if (flashModel) return flashModel;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("ERROR: GEMINI_API_KEY is missing in .env");
    process.exit(1);
  }
  const genAI = new GoogleGenerativeAI(apiKey);
  flashModel = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
  return flashModel;
}

module.exports = { getFlashModel };
