// server/routes/interviewRoutes.js
const router = require("express").Router();
const ctrl = require("../controllers/interviewController");


// Interview flow
router.post("/start-interview", ctrl.startInterview);
router.post("/answer", ctrl.answer);
router.post("/end-interview", ctrl.endInterview);

// Past interviews
router.get("/interviews/:userId", ctrl.listByUser);

// Feedback + PDF
router.get("/interviews/:sessionId/feedback", ctrl.getFeedback);
router.post("/interviews/:sessionId/feedback", ctrl.generateFeedback);
router.get("/interviews/:sessionId/pdf", ctrl.getPdf);

module.exports = router;
