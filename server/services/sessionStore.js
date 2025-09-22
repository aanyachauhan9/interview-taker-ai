// server/services/sessionStore.js
// In-memory session store. Swap to Mongo later if you want.

const sessions = Object.create(null);

/**
 * Keep the seed instruction (first message), and only retain the last `maxTurns`
 * user/model turns to keep prompts short & cheap.
 */
function trimHistoryKeepSeed(history, maxTurns = 10) {
  if (!Array.isArray(history) || history.length <= 1) return history || [];
  const seed = history[0];
  const tail = history.slice(-Math.max(1, maxTurns));
  return [seed, ...tail.filter((_, i) => i !== 0)];
}

module.exports = { sessions, trimHistoryKeepSeed };
