// Consume one ordered radar watch --jsonl stream. Never retain a verdict
// across invalidation, even when the next analysis has no usable report.
export function update(previous, event) {
  const {type, state, time} = event
  const key = state?.key
  const pending = {status: 'unknown', time, key}
  if (!key || !Number.isFinite(Date.parse(time))) return pending
  if (type === 'heartbeat' || type === 'attributed') {
    return previous?.key === key ? {...previous, time} : pending
  }
  if (type === 'changed' || type === 'checking') return {...pending, status: 'checking'}
  if (type === 'error') return {...pending, status: 'error', reason: event.error}
  const report = event.result?.value
  const gate = report?.gate
  if (type !== 'completed' || !['pass','fail','blocked','error'].includes(gate?.verdict)
      || !Array.isArray(gate.required_checks) || !gate.required_checks.length) return pending
  return {
    status: 'observed', key, time, checkedAt: time,
    branches: state.value?.branches, verdict: gate.verdict,
    explanation: gate.explanation, checks: gate.required_checks,
    conflicts: report.conflicts, limitations: report.limitations
  }
}
