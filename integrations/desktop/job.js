el("prefs").onclick = () => {
  el("settings").hidden = !el("settings").hidden;
  el("prefs").setAttribute("aria-expanded", String(!el("settings").hidden));
};
function pick(team) {
  el("team").value = team;
  return el("team").selectedIndex >= 0;
}
el("team").onchange = () => (localStorage.team = el("team").value);
// Until the user chooses, offer every agent that is installed.
if (!pick(localStorage.team))
  desk.installed().then((found) => pick(found.join()) || pick("codex,claude"));
// The first agent of a team also plans and reviews.
let phases = {};
const outline = (team) => ({
  plan: "01　Plan · " + titles[team[0]],
  ...Object.fromEntries(team.map((name) => [name, "02　" + titles[name]])),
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
desk.progress((key, message) => {
  const phase = el("phase-" + key);
  if (!phase) return;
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
  busy(true);
  el("settings").hidden = true;
  el("prefs").setAttribute("aria-expanded", "false");
  el("jobState").textContent = tr("Başlatılıyor…");
  el("jobFlow").replaceChildren();
  add(el("jobFlow"), "small", cwd);
  const team = el("team").value.split(",");
  phases = outline(team);
  for (const [key, title] of Object.entries(phases)) {
    const phase = add(el("jobFlow"), "details");
    phase.id = "phase-" + key;
    add(phase, "summary", title);
  }
  try {
    const result = await desk.orchestrate(
      cwd,
      task,
      el("runTests").checked,
      el("heal").checked,
      team,
    );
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
