const { tr } = require("./locale.cjs");
const { agents, kind } = require("./agents.cjs");

function createHandover({ relay, kinds, files, signal, ready, emit }) {
  // Agents whose account has no quota left, with the reason their CLI gave.
  const empty = new Map();
  // Never look outside the selected team, even when every account is exhausted.
  return async function pass(phase, name, step, lead) {
    for (;;) {
      try {
        if (empty.has(kind(name))) throw empty.get(kind(name));
        return { name, answer: await step(name) };
      } catch (e) {
        signal.throwIfAborted();
        const reason = e.quotaReason;
        if (relay !== true || !reason) throw e;
        empty.set(kind(name), e);
        const reasons = [...empty].map(
          ([k, r]) => agents[k].title + ": " + r.quotaReason,
        );
        let next;
        for (const k of kinds) {
          if (!files[k] || empty.has(k) || (lead && !agents[k].lead)) continue;
          try {
            await ready(k);
            signal.throwIfAborted();
            if (empty.has(k)) continue;
            next = k;
            break;
          } catch {
            signal.throwIfAborted();
            reasons.push(agents[k].title + tr(": giriş yapılmamış"));
          }
        }
        if (!next)
          throw Error([tr("Devralacak ajan kalmadı."), ...reasons].join("\n"));
        emit(
          phase,
          tr("Limit doldu: ") +
            agents[kind(name)].title +
            tr(". Devralan: ") +
            agents[next].title +
            "\n" +
            reason,
          agents[next].title,
        );
        name = next;
      }
    }
  };
}
module.exports = { createHandover };
