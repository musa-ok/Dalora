let worktrees = [];
const el = (id) => document.getElementById(id);
const add = (parent, tag, text = "", cls = "") => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  parent.append(node);
  return node;
};
el("choose").onclick = () => desk.choose();
el("restart").onclick = el("dirty").onchange = () =>
  desk.watch(el("dirty").checked);
const expanded = new Set();
const files = (t) =>
  new Set([...(t.staged || []), ...(t.unstaged || []), ...(t.untracked || [])]);
const names = {
  starting: "Bağlanıyor",
  changed: "Değişiklik algılandı",
  checking: "Kontrol ediliyor",
  completed: "Kontrol tamamlandı",
  error: "İzleme hatası",
};
desk.listen((e) => {
  if (!names[e.type]) return;
  const log = el("log");
  if (e.type === "starting") log.replaceChildren();
  el("where").title = e.repo;
  el("path").textContent = e.repo.split("/").pop();
  el("path").title = e.repo;
  el("dirty").checked = e.dirty;
  const state = e.state?.value;
  const trees = (worktrees = state?.worktrees || []);
  const report = e.type === "completed" ? e.result?.value : null;
  const gate = report?.gate;
  el("alert").textContent = e.error || gate?.verdict === "fail" ? "!" : "";
  const count = new Map();
  for (const t of trees)
    for (const f of files(t)) count.set(f, (count.get(f) || 0) + 1);
  const shared = [...count.keys()].filter((f) => count.get(f) > 1);
  const cards = el("cards");
  cards.replaceChildren();
  for (const [label, n] of [
    ["Çalışma dizini", trees.length],
    ["Değişen yerel dosya", count.size],
    ["Ortak dosya", shared.length],
  ]) {
    const card = add(cards, "article");
    add(card, "small", label);
    add(
      card,
      "strong",
      state ? n : "—",
      n && label.startsWith("Ortak") ? "warn" : "",
    );
  }
  const list = el("trees");
  list.replaceChildren();
  for (const t of trees) {
    const card = add(list, "article");
    const key = JSON.stringify([t.path, t.branch]);
    add(card, "button", "＋ Oturum", "launch").onclick = () =>
      launch("codex", t.path);
    add(card, "b", t.branch || "Detached HEAD");
    add(card, "small", t.path);
    add(
      card,
      "code",
      t.commit.slice(0, 8) +
        " · " +
        (state.branches?.includes(t.branch)
          ? "Analize dahil"
          : "Analize dahil değil"),
    );
    if (
      t.branch?.startsWith("radar/") &&
      t.path.includes("/.radar-desk/worktrees/")
    ) {
      const remove = add(card, "button", "Dizini kaldır");
      remove.onclick = async () => {
        const msg = await desk.remove(t.path);
        if (msg) alert(msg);
        else desk.watch(el("dirty").checked);
      };
    }
    const paths = files(t);
    if (paths.size) {
      const details = add(card, "details");
      details.open = expanded.has(key);
      details.ontoggle = () =>
        details.open ? expanded.add(key) : expanded.delete(key);
      add(details, "summary", paths.size + " yerel dosya");
      for (const f of paths)
        add(details, "code", f, count.get(f) > 1 ? "warn" : "");
    } else add(card, "small", "Yerel değişiklik yok");
  }
  if (shared.length)
    add(list, "p", "Turuncu dosyalar birden fazla dizinde değişmiş olabilir.");
  const panel = el("gate");
  panel.replaceChildren();
  add(
    panel,
    "b",
    gate?.verdict?.toUpperCase() ||
      (e.type === "completed" ? "Doğrulanmadı" : names[e.type]),
    gate?.verdict === "pass" ? "good" : "warn",
  );
  if (e.error) add(panel, "p", e.error);
  if (report && !gate) add(panel, "p", "Henüz karşılaştırılacak dal yok.");
  for (const f of report?.conflicts || []) add(panel, "code", f, "warn");
  for (const c of gate?.required_checks || []) {
    const d = add(panel, "details");
    add(d, "summary", c.id + " · " + c.status);
    add(d, "p", c.explanation);
  }
  add(
    panel,
    "small",
    (e.dirty ? "Kaydedilmiş değişiklik önizlemesi" : "Yalnızca commit’ler") +
      " · Statik analiz. Test çalıştırılmadı.",
  );
  log.prepend(
    add(
      log,
      "div",
      new Date(e.time || Date.now()).toLocaleTimeString("tr-TR") +
        "  " +
        names[e.type] +
        " " +
        (gate?.verdict || ""),
    ),
  );
  if (log.children.length > 8) log.lastChild.remove();
});
