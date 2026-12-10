function safeErrorText(err) {
  const raw = err && err.message ? err.message : 'Unknown error';
  return raw.replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted]');
}

// Prisma errors can include the connection string, so only a redacted message is logged.
function sendDegraded(res, err, label) {
  console.error(`${label} failed.`);
  console.error(safeErrorText(err));
  res.status(503).json({ status: 'degraded' });
}

module.exports = { safeErrorText, sendDegraded };
