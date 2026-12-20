const sessions = new Map(),
  early = new Map();
let project = false;
let current,
  other,
  unread = 0;
const notes = [];
function messages() {
  const box = el("notes");
  box.replaceChildren();
  const items = notes.filter((n) => n.repo === current?.repo);
  if (!items.length) add(box, "small", tr("Henüz mesaj yok."));
  for (const n of items.slice().reverse()) {
    const row = add(box, "div");
    add(
      row,
      "small",
      new Date(n.time).toLocaleTimeString(tr("tr-TR")) +
        " · #" +
        n.from +
        " → #" +
        n.to,
    );
    add(row, "span", n.text);
  }
  el("chat").textContent = tr("Mesajlar") + (unread ? " · " + unread : "");
}
desk.note((n) => {
  const repo = sessions.get(n.to)?.repo;
  notes.push({ ...n, repo });
  if (notes.length > 200) notes.shift();
  if (el("messages").hidden || !current || repo !== current.repo) unread++;
  messages();
});
el("chat").onclick = () => {
  el("messages").hidden = !el("messages").hidden;
  if (!el("messages").hidden) unread = 0;
  messages();
};
el("split").onchange = () => {
  other = sessions.get(Number(el("split").value));
  render();
  resize();
  current.term.focus();
};

function resize() {
  if (!current) return;
  for (const s of [current, other].filter(Boolean)) {
    if (!s.term.element) continue;
    s.fit.fit();
    const { id, term } = s;
    desk.control(id, "size", term.cols, term.rows);
  }
}
new ResizeObserver(resize).observe(el("terms"));
function render() {
  el("home").classList.toggle("active", !current && !project);
  el("project").classList.toggle("active", !current && project);
  el("startPage").hidden = project;
  el("projectPage").hidden = !project;
  el("overview").hidden = !!current;
  el("console").hidden = !current;
  el("where").textContent = current
    ? titles[current.name] + " / " + current.branch
    : project
      ? tr("Proje durumu")
      : tr("Genel bakış");
  el("sessions").replaceChildren();
  el("total").textContent = [...sessions.values()].filter(
    (s) => !s.done,
  ).length;
  if (!sessions.size) add(el("sessions"), "p", tr("Henüz oturum yok."));
  const split = el("split");
  split.replaceChildren();
  add(split, "option", tr("Tek terminal")).value = "";
  el("terms").classList.toggle("dual", !!other);
  for (const s of sessions.values()) {
    if (current && s !== current && !s.done) {
      const option = add(
        split,
        "option",
        tr("Yan yana · ") + titles[s.name] + " #" + s.id,
      );
      option.value = s.id;
      option.selected = other === s;
    }

    const btn = add(
      el("sessions"),
      "button",
      "",
      current === s ? "active" : "",
    );
    add(btn, "i", "", s.done ? "off" : "");
    btn.append(titles[s.name] + "  #" + s.id);
    add(btn, "small", s.branch + (s.done ? tr(" · Kapandı") : ""));
    btn.onclick = () => show(s);
    s.host.hidden = current !== s && other !== s;
    s.host.classList.toggle("selected", current === s);
    s.caption.textContent =
      titles[s.name] +
      " #" +
      s.id +
      "  /  " +
      s.branch +
      (s.done ? tr(" · Kapandı") : "");
  }
  if (current) {
    messages();
    el("title").textContent =
      titles[current.name] +
      " #" +
      current.id +
      (current.done ? tr(" · Çıkış ") + current.code : tr(" · Açık"));
    el("cwd").textContent = current.cwd;
    el("interrupt").disabled = current.done;
    el("stop").textContent = current.done ? tr("Oturumu kaldır") : tr("Durdur");
  }
}
function show(s) {
  if (s && s === other) other = current;
  else if (s !== current) other = undefined;
  current = s;
  render();
  resize();
  s?.term.focus();
}
el("home").onclick = () => {
  project = false;
  show();
};
el("project").onclick = () => {
  project = true;
  show();
};
el("interrupt").onclick = () => desk.control(current.id, "input", "\x03");
el("stop").onclick = () => {
  if (current.done) {
    sessions.delete(current.id);
    current.term.dispose();
    current.host.remove();
    show();
  } else if (confirm(tr("Bu oturumu durdurmak istiyor musun?")))
    desk.control(current.id, "stop");
};
function receive(id, op, data) {
  const s = sessions.get(id);
  if (!s) {
    if (!early.has(id)) early.set(id, []);
    early.get(id).push([op, data]);
    return;
  }
  if (op === "data") s.term.write(data);
  else {
    if (other === s) other = undefined;
    s.done = true;
    s.code = data;
    render();
  }
}
desk.terminal(receive);
function hint() {
  const path = el("folder").value;
  el("start").disabled = !path;
  el("hint").textContent = !path
    ? tr("Önce geçerli bir Git deposu aç.")
    : el("isolated").checked
      ? path +
        tr(
          " · Son commit temel alınır. Yerel değişiklikler kopyalanmaz. Oturum kapanınca dizin korunur.",
        )
      : path +
        ([...sessions.values()].some((s) => !s.done && s.cwd === path)
          ? tr(
              " · Bu dizinde başka bir oturum açık. Dosyalar ortak kullanılacak.",
            )
          : "");
}
function launch(name, path) {
  el("agent").value = name;
  el("folder").replaceChildren();
  for (const t of worktrees) {
    const option = add(
      el("folder"),
      "option",
      (t.branch || t.commit.slice(0, 8)) + " — " + t.path,
    );
    option.value = t.path;
  }
  if (path) el("folder").value = path;
  hint();
  el("modal").showModal();
}
el("isolated").onchange = el("folder").onchange = hint;
el("cancel").onclick = () => el("modal").close();
el("new").onclick = () => launch("codex");
for (const name of Object.keys(titles)) el(name).onclick = () => launch(name);
el("start").onclick = async () => {
  let name = el("agent").value,
    cwd = el("folder").value;
  let branch =
    worktrees.find((t) => t.path === cwd)?.branch || cwd.split("/").pop();
  el("start").disabled = true;
  const previous = current;
  const result = await desk
    .launch(name, cwd, el("isolated").checked)
    .catch((e) => ({ error: e.message }));
  const { id, error, repo } = result;
  cwd = result.cwd;
  branch = result.branch;
  el("start").disabled = false;
  if (error) {
    el("hint").textContent = error;
    return;
  }
  el("modal").close();
  const host = add(el("terms"), "div");
  const caption = add(host, "button", "", "caption");
  const area = add(host, "div", "", "area");
  const term = new Terminal({
    fontFamily: "Menlo, monospace",
    fontSize: 14,
    scrollback: 8000,
    cursorBlink: true,
    theme: { background: "#101116", foreground: "#e8e7ed", cursor: "#b6a0ff" },
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  const s = {
    id,
    name,
    cwd,
    branch,
    repo,
    caption,
    host,
    term,
    fit,
    done: false,
  };
  host.addEventListener(
    "pointerdown",
    () => {
      if (current !== s) show(s);
    },
    true,
  );
  caption.onclick = () => show(s);
  sessions.set(id, s);
  other =
    previous && !previous.done && previous.repo === repo ? previous : undefined;

  current = s;
  render();
  term.open(area);
  term.onData((data) => desk.control(id, "input", data));
  show(s);
  for (const args of early.get(id) || []) receive(id, ...args);
  early.delete(id);
};
render();
