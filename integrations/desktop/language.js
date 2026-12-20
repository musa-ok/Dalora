let locale = desk.language();
const tr = (key) => (locale === "en" ? (translations[key] ?? key) : key);
const translations = desk.words;
const translateStatic = [];
const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
while (walker.nextNode()) {
  const n = walker.currentNode;
  const key = n.data.trim().replace(/[ \n\t]+/g, " ");
  if (Object.hasOwn(translations, key))
    translateStatic.push(() => (n.data = tr(key)));
}
for (const element of document.querySelectorAll(
  "[placeholder],[aria-label],[title]",
)) {
  for (const a of ["placeholder", "aria-label", "title"]) {
    const key = element.getAttribute(a);
    if (key) translateStatic.push(() => element.setAttribute(a, tr(key)));
  }
}
function applyLanguage() {
  document.documentElement.lang = locale;
  document.getElementById("lang").value = locale;
  for (const translate of translateStatic) translate();
}
applyLanguage();
document.getElementById("lang").onchange = (e) => {
  const state = document.getElementById("jobState");
  const status = Object.keys(translations).find(
    (k) => tr(k) === state.textContent,
  );
  locale = desk.language(e.target.value);
  const keep = state.textContent;
  applyLanguage();
  state.textContent = keep;
  if (status) state.textContent = tr(status);
  if (lastEvent) {
    el("log").replaceChildren();
    paint(lastEvent);
  }
  render();
  messages();
  el("prefs").lastChild.textContent = el("runTests").checked
    ? tr("Testler açık")
    : tr("Ayarlar");
  if (phases.review)
    phases.review = phases.review.replace(
      /^[^→]*?(?= →|$)/,
      tr("04　Kod incelemesi"),
    );
  for (const [key, title] of Object.entries(phases)) {
    const phase = el("phase-" + key);
    if (phase && key !== "gate")
      phase.querySelector("summary").textContent =
        title + (phase.querySelector("pre") ? "  ·  " + tr("Güncellendi") : "");
  }

  picker.update();
  if (current) resize();
};
