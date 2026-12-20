// Keep provider order stable so the first slot always belongs to a lead.
const picker = (() => {
  const names = Object.keys(titles);
  const available = names.filter((n) => desk.agents[n].installed);
  const leads = available.filter((n) => desk.agents[n].lead);
  const saved = (localStorage.team || "").split(",");
  const counts = Object.fromEntries(names.map((n) => [n, 0]));
  const rows = {};
  const slots = () =>
    names.flatMap((n) =>
      Array.from({ length: counts[n] }, (_, i) => (i ? n + "-" + (i + 1) : n)),
    );
  const valid = () =>
    slots().length >= 2 &&
    slots().length <= 3 &&
    leads.some((n) => counts[n] > 0);
  if (saved.length <= 3) {
    for (const slot of saved) {
      const name = slot.split("-")[0];
      if (available.includes(name)) counts[name]++;
    }
  }
  if (!valid() || slots().join() !== saved.join()) {
    for (const n of names) counts[n] = 0;
    if (leads.length) {
      counts[leads[0]]++;
      counts[leads[1] || leads[0]]++;
    }
  }

  function update() {
    const total = slots().length;
    el("teamName").textContent =
      names
        .filter((n) => counts[n])
        .map((n) => (counts[n] > 1 ? counts[n] + "× " : "") + titles[n])
        .join(" + ") || tr("Ajanlar");
    el("teamHint").textContent = !leads.length
      ? tr("Başlamak için Codex veya Claude Code kur.")
      : valid()
        ? tr("Plan ve inceleme · ") + titles[slots()[0]]
        : tr(
            "İki veya üç ajan seç. En az biri Codex ya da Claude Code olmalı.",
          );
    for (const name of names) {
      const { less, more, value } = rows[name];
      const installed = available.includes(name);
      value.textContent = installed ? counts[name] : tr("Kurulu değil");
      less.disabled = !counts[name];
      more.disabled =
        !installed ||
        total >= 3 ||
        (!desk.agents[name].lead && counts[name] >= 2);
      less.setAttribute("aria-label", titles[name] + tr(" sayısını azalt"));
      more.setAttribute("aria-label", titles[name] + tr(" sayısını artır"));
    }
    const multiple = names.filter((n) => counts[n]).length > 1;
    el("relay").disabled = !multiple || el("team").disabled;
    el("relayHint").textContent = multiple
      ? tr(
          "Yalnızca bu görev için geçerli. Devralan ekip üyesi kodu ve yarım kalan değişiklikleri görebilir.",
        )
      : tr("Devir için iki farklı ajan türü seç.");
  }

  for (const name of names) {
    const row = add(el("teamRows"), "div");
    add(row, "span", titles[name]);
    const less = add(row, "button", "−");
    const value = add(row, "output");
    const more = add(row, "button", "+");
    rows[name] = { less, value, more };
    for (const [button, delta] of [
      [less, -1],
      [more, 1],
    ]) {
      button.onclick = () => {
        counts[name] += delta;
        el("relay").checked = false;
        if (valid()) localStorage.team = slots().join();
        update();
      };
    }
  }
  update();
  return { slots, valid, update };
})();
