const { jsPDF } = require("jspdf");

// Remove seed + duplicates + controller prompts
function cleanHistory(history = []) {
  const out = [];
  const isSeed = (t) => /you are a calm, realistic interviewer/i.test(t);
  const isInternal = (t) =>
    /ask the next interview question|begin interview/i.test(t);

  for (const m of history) {
    const role = m.role;
    const text = String(m.parts?.[0]?.text || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    if (isSeed(text) || isInternal(text)) continue;

    const prev = out[out.length - 1];
    if (prev && prev.role === role && prev.text === text) continue; // collapse exact duplicates
    out.push({ role, text });
  }
  return out;
}

function addWrappedText(doc, text, x, y, maxWidth, lineHeight, marginY) {
  const lines = doc.splitTextToSize(text, maxWidth);
  let cursor = y;
  const pageHeight = doc.internal.pageSize.getHeight();

  for (const line of lines) {
    if (cursor > pageHeight - marginY) {
      doc.addPage();
      cursor = marginY;
    }
    doc.text(line, x, cursor);
    cursor += lineHeight;
  }
  return cursor;
}

function buildFeedbackPdf({
  sessionId,
  userId,
  role,
  createdAt,
  ended,
  history = [],
  feedback = "",
}) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const marginX = 56;
  const marginY = 56;
  const colW = W - marginX * 2;
  const line = 18;

  let y = marginY;

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("Interview Report", marginX, y);
  y += line * 1.5;

  // Meta
  doc.setFontSize(12).setFont("helvetica", "normal");
  y = addWrappedText(
    doc,
    `Session: ${sessionId}   •   User: ${userId}   •   Role: ${role}`,
    marginX,
    y,
    colW,
    line,
    marginY
  );
  y = addWrappedText(
    doc,
    `Created: ${
      createdAt ? new Date(createdAt).toLocaleString() : ""
    }   •   Ended: ${ended ? "Yes" : "No"}`,
    marginX,
    y,
    colW,
    line,
    marginY
  );
  y += line;

  // Divider
  doc.setDrawColor(180).line(marginX, y, W - marginX, y);
  y += line;

  // Transcript
  doc
    .setFont("helvetica", "bold")
    .setFontSize(16)
    .text("Transcript", marginX, y);
  y += line;
  doc.setFont("helvetica", "normal").setFontSize(12);

  const cleaned = cleanHistory(history);
  if (cleaned.length === 0) {
    y = addWrappedText(
      doc,
      "— No transcript available —",
      marginX,
      y,
      colW,
      line,
      marginY
    );
  } else {
    cleaned.forEach((m, i) => {
      const who = m.role === "user" ? "You:" : "Interviewer:";
      doc.setFont("helvetica", "bold");
      y = addWrappedText(
        doc,
        `${i + 1}. ${who}`,
        marginX,
        y,
        colW,
        line,
        marginY
      );

      doc.setFont("helvetica", "normal");
      y = addWrappedText(
        doc,
        m.text,
        marginX + 40,
        y,
        colW - 40,
        line,
        marginY
      );
      y += line / 2; // extra space
    });
  }

  // Feedback
  if (y > H - marginY - 120) {
    doc.addPage();
    y = marginY;
  }
  doc.setFont("helvetica", "bold").setFontSize(16).text("Feedback", marginX, y);
  y += line;
  doc.setFont("helvetica", "normal").setFontSize(12);
  const fb = feedback.trim() || "— No feedback generated —";
  y = addWrappedText(doc, fb, marginX, y, colW, line, marginY);

  // Footer page numbers
  const pages = doc.getNumberOfPages();
  doc.setFontSize(10).setTextColor(120);
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    const text = `Page ${p} of ${pages}`;
    doc.text(text, W - marginX - doc.getTextWidth(text), H - 20);
  }

  return Buffer.from(doc.output("arraybuffer"));
}

module.exports = { buildFeedbackPdf };
