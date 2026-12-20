const { tr } = require("./locale.cjs");
// Radar's diagnostic indexes refer to report.inputs, not worker launch order.
const key = (e) => JSON.stringify([e.cwd || ".", e.command]);
function route(report, refs) {
  const jobs = new Map();
  for (const e of report.executions || []) {
    if (e.status !== "failed" || !e.observation?.tests_failed) continue;
    const trace = report.observed_attributions?.find(
      (a) => a.selection_id === e.selection_id && key(a) === key(e),
    );
    if (
      trace?.outcome !== "isolated" ||
      trace.evidence !== "observed_test" ||
      trace.reproducing?.length !== 1
    )
      continue;
    const subset = trace.reproducing[0];
    if (
      subset.length !== 1 ||
      !trace.runs?.some((r) => r.branches.length === 0 && r.status === "passed")
    )
      continue;
    const index = refs.indexOf(report.inputs[subset[0]]);
    if (index < 0) continue;
    const finding = report.findings?.find((f) => f.id === trace.finding_id);
    const evidence = {
      command: e.command,
      cwd: e.cwd || ".",
      failed: e.observation.failed_cases,
      locations: e.observation.locations,
      diagnosis: finding?.explanation,
    };
    if (!jobs.has(index)) jobs.set(index, []);
    jobs.get(index).push(evidence);
  }
  return jobs;
}
function confirmed(report, required) {
  return [...required].every(([id, count]) =>
    report.executions?.some(
      (e) =>
        key(e) === id &&
        e.status === "passed" &&
        e.observation?.tests_run - (e.observation?.tests_skipped || 0) >= count,
    ),
  );
}
async function verify({ refs, limit, check, repair, emit, workers, signal }) {
  const required = new Map();
  for (let round = 0; ; round++) {
    signal.throwIfAborted();
    emit(
      "gate",
      round
        ? tr("Yeniden test · ") + round + "/" + limit
        : tr("Commit’ler birlikte inceleniyor…"),
    );
    const report = await check();
    const gate = report.gate;
    if (!gate?.verdict) throw Error(tr("Radar sonucu alınamadı."));
    const failures = (report.executions || []).filter(
      (e) => e.status === "failed" && e.observation?.tests_failed,
    );
    const summary = [
      gate.verdict.toUpperCase(),
      ...(report.conflicts || []),
      ...failures.map(
        (e) =>
          e.command.join(" ") +
          " · " +
          (e.observation.failed_cases || []).join(", "),
      ),
      ...(gate.required_checks || []).map(
        (c) => c.id + " · " + c.status + "  " + c.explanation,
      ),
      ...(report.limitations || []),
    ].join("\n");
    emit("gate", summary);
    const result = { verdict: gate.verdict, summary };
    if (gate.verdict === "pass" && !confirmed(report, required)) {
      emit(
        "gate",
        tr("Önceki başarısız test komutlarının tamamı doğrulanamadı."),
      );
      return {
        verdict: "blocked",
        summary:
          summary + "\nBLOCKED: original failing tests were not verified.",
      };
    }
    if (!limit || gate.verdict !== "fail" || !failures.length) return result;
    if (round >= limit) {
      emit("gate", tr("Düzeltme sınırına ulaşıldı."));
      return result;
    }
    const jobs = route(report, refs);
    if (!jobs.size) {
      emit(
        "gate",
        tr("Hata tek bir ajana bağlanamadı. Otomatik düzeltme yapılmadı."),
      );
      return result;
    }
    for (const e of failures)
      required.set(
        key(e),
        Math.max(
          required.get(key(e)) || 1,
          e.observation.tests_run - (e.observation.tests_skipped || 0) || 1,
        ),
      );
    for (const [i, evidence] of jobs) {
      signal.throwIfAborted();
      emit(
        "gate",
        tr("Düzeltme ") +
          (round + 1) +
          "/" +
          limit +
          " → " +
          workers[i] +
          tr(" · Hata bu branch üzerinde yeniden üretildi."),
      );
      refs[i] = await repair(i, evidence, round + 1);
    }
  }
}
module.exports = { verify, route, confirmed };
