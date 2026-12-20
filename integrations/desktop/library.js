el("past").onclick = async () => {
  const list = el("records");
  list.replaceChildren();
  const entries = await desk.history();
  if (!entries.length)
    add(list, "p", tr("Tamamlanan görevler burada görünecek."));
  for (const e of entries) {
    const d = add(list, "details");
    add(
      d,
      "summary",
      new Date(e.time).toLocaleString(tr("tr-TR")) +
        " · " +
        e.status.toUpperCase() +
        " · " +
        e.task.slice(0, 80),
    );
    add(d, "pre", [e.cwd, e.task, ...e.events].join("\n\n"));
  }
  el("history").showModal();
};
el("dismiss").onclick = () => el("history").close();
el("erase").onclick = async () => {
  if (confirm(tr("Yerel görev geçmişi silinsin mi?"))) {
    const ok = await desk.erase();
    if (ok) el("records").replaceChildren();
    else alert(tr("Önce çalışan görevi tamamla."));
  }
};
