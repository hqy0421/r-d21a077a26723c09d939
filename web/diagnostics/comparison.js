function percentile(values, rank) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil(sorted.length * rank) - 1);
  return sorted[index];
}

function pairSegment(events, frames, id) {
  const rows = events.filter((entry) => entry.session === id);
  const begin = rows.find((entry) => entry.type === 'compositionstart');
  const stop = rows.find((entry) => entry.type === 'compositionend');
  if (!begin || !stop) return null;
  const measurements = frames.filter((frame) => frame.session === id);
  const latency = measurements.map((measurement) => measurement.fromEventMs);
  const updates = rows.filter((entry) => entry.type === 'compositionupdate' && entry.value);
  return {
    id,
    section: begin.section,
    firstMs: begin.atMs,
    elapsedMs: Math.max(0, stop.atMs - begin.atMs),
    inputRoundCount: updates.length,
    output: stop.value,
    frameCount: measurements.length,
    p50Ms: percentile(latency, 0.5),
    p95Ms: percentile(latency, 0.95)
  };
}

export function compareCompositions(events, frames) {
  const sessions = new Set(events.map((entry) => entry.session));
  sessions.delete(null);
  const rows = [];
  for (const id of sessions) {
    const pair = pairSegment(events, frames, id);
    if (pair) rows.push(pair);
  }
  return rows.sort((a, b) => a.firstMs - b.firstMs).slice(-12).reverse();
}

export function compareRows(a, b) {
  return {
    candidateDelta: a.inputRoundCount - b.inputRoundCount,
    durationDeltaMs: Math.round((a.elapsedMs - b.elapsedMs) * 100) / 100,
    tailDeltaMs: a.p95Ms === null || b.p95Ms === null ? null : a.p95Ms - b.p95Ms
  };
}
