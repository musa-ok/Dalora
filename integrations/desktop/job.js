function showPanel(id) {
  for (const button of [el("team"), el("prefs")]) {
    const panel = el(button.getAttribute("aria-controls"));
    panel.hidden = id !== button.id;
    button.setAttribute("aria-expanded", String(!panel.hidden));
  }
}
for (const button of [el("team"), el("prefs")])
  button.onclick = () =>
    showPanel(
      button.getAttribute("aria-expanded") === "true" ? null : button.id,
    );
el("job").addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  el("job").querySelector('button[aria-expanded="true"]')?.focus();
  showPanel(null);
});
// The first agent of a team also plans and reviews. claude-2 is a second Claude.
let phases = {};
const titled = (slot) => {
  const [name, number] = slot.split("-");
  return titles[name] + (number ? " " + number : "");
};
const outline = (team) => ({
  plan: "01　Plan · " + titled(team[0]),
  ...Object.fromEntries(team.map((slot) => [slot, "02　" + titled(slot)])),
  gate: "03　Radar",
  review: tr("04　Kod incelemesi"),
});
el("runTests").onchange = () => {
  el("heal").disabled = !el("runTests").checked;
  el("prefs").lastChild.textContent = el("runTests").checked
    ? tr("Testler açık")
    : tr("Ayarlar");
};
function busy(value) {
  el("heal").disabled = value || !el("runTests").checked;
  for (const id of ["task", "runTests", "jobRoot", "team", "go", "choose"])
    el(id).disabled = value;
  el("abort").hidden = !value;
  if (!value) el("relay").checked = false;
  picker.update();
}
desk.listen((e) => {
  if (!el("go").disabled && e.state?.value?.worktrees) {
    const selected = el("jobRoot").value;
    el("jobRoot").replaceChildren();
    for (const t of e.state.value.worktrees) {
      const option = add(
        el("jobRoot"),
        "option",
        t.branch || t.commit.slice(0, 8),
      );
      option.value = t.path;
      option.title = t.path;
      if (t.path === selected || (!selected && t.path === e.repo))
        option.selected = true;
    }
  }
});
desk.progress((key, message, next) => {
  const phase = el("phase-" + key);
  if (!phase) return;
  if (next) phases[key] += " → " + next;
  if (key === "review") phase.open = true;
  phase.querySelector("summary").textContent =
    phases[key] +
    "  ·  " +
    (key === "gate" ? message.split("\n")[0].slice(0, 80) : tr("Güncellendi"));
  add(phase, "pre", message);

  el("jobState").textContent = phases[key];
});
el("abort").onclick = () => desk.abort();
el("go").onclick = async () => {
  const task = el("task").value.trim();
  const cwd = el("jobRoot").value;
  if (!task || !cwd) {
    el("jobState").textContent = tr("Görev ve kaynak dizin seç.");
    return;
  }
  if (!picker.valid()) {
    showPanel("team");
    return;
  }
  busy(true);
  showPanel(null);
  el("jobState").textContent = tr("Başlatılıyor…");
  el("jobFlow").replaceChildren();
  add(el("jobFlow"), "small", cwd);
  const team = picker.slots();
  phases = outline(team);
  for (const [key, title] of Object.entries(phases)) {
    const phase = add(el("jobFlow"), "details");
    phase.id = "phase-" + key;
    add(phase, "summary", title);
  }
  try {
    const result = await desk.orchestrate(cwd, task, team, {
      tests: el("runTests").checked,
      heal: el("heal").checked,
      relay: el("relay").checked,
    });
    el("jobState").textContent = result.error
      ? tr("Durduruldu")
      : "Radar · " + result.verdict.toUpperCase();
    add(
      el("jobFlow"),
      "pre",
      result.error ||
        tr("İnceleme tamamlandı. Ana branch’e birleştirme yapılmadı."),
      result.error || result.verdict !== "pass" ? "warn" : "good",
    );
  } catch (e) {
    el("jobState").textContent = tr("İşlem hatası");
    add(el("jobFlow"), "pre", e.message, "warn");
  } finally {
    if (el("jobFlow").lastChild?.tagName === "PRE")
      el("jobFlow").prepend(el("jobFlow").lastChild);
    el("jobFlow").scrollTop = 0;
    busy(false);
  }
};
