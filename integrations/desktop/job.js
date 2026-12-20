el("prefs").onclick = () => {
  el("settings").hidden = !el("settings").hidden;
  el("prefs").setAttribute("aria-expanded", String(!el("settings").hidden));
};
const phases = {
  plan: "01　Plan · Codex",
  codex: "02　Codex",
  claude: "02　Claude Code",
  gate: "03　Radar",
  review: "04　Kod incelemesi",
};
el("runTests").onchange = () => {
  el("heal").disabled = !el("runTests").checked;
  el("prefs").lastChild.textContent = el("runTests").checked
    ? "Testler açık"
    : "Ayarlar";
};
function busy(value) {
  el("heal").disabled = value || !el("runTests").checked;
  for (const id of ["task", "runTests", "jobRoot", "go", "choose"])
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
    (key === "gate" ? message.split("\n")[0].slice(0, 52) : "Güncellendi");
  add(phase, "pre", message);

  el("jobState").textContent = phases[key];
});
el("abort").onclick = () => desk.abort();
el("go").onclick = async () => {
  const task = el("task").value.trim();
  const cwd = el("jobRoot").value;
  if (!task || !cwd) {
    el("jobState").textContent = "Görev ve kaynak dizin seç.";
    return;
  }
  busy(true);
  el("settings").hidden = true;
  el("prefs").setAttribute("aria-expanded", "false");
  el("jobState").textContent = "Başlatılıyor…";
  el("jobFlow").replaceChildren();
  add(el("jobFlow"), "small", cwd);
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
    );
    el("jobState").textContent = result.error
      ? "Durduruldu"
      : "Radar · " + result.verdict.toUpperCase();
    add(
      el("jobFlow"),
      "pre",
      result.error ||
        "İnceleme tamamlandı. Ana branch’e birleştirme yapılmadı.",
      result.error || result.verdict !== "pass" ? "warn" : "good",
    );
  } catch (e) {
    el("jobState").textContent = "İşlem hatası";
    add(el("jobFlow"), "pre", e.message, "warn");
  } finally {
    if (el("jobFlow").lastChild?.tagName === "PRE")
      el("jobFlow").prepend(el("jobFlow").lastChild);
    el("jobFlow").scrollTop = 0;
    busy(false);
  }
};
