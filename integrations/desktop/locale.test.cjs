const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const en = require("./en.json");
const locale = require("./locale.cjs");
const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
test("every interface string has an English translation", () => {
  const missing = [];
  const sources = fs
    .readdirSync(__dirname)
    .filter((f) => /\.c?js$/.test(f) && !f.endsWith(".test.cjs"));
  for (const file of sources)
    for (const [, key] of read(file).matchAll(/\btr\(\s*("(?:[^"\\]|\\.)*")/g))
      if (!Object.hasOwn(en, JSON.parse(key))) missing.push(file + ": " + key);
  const html = read("index.html").replace(/<(script|svg)[\s\S]*?<\/\1>/g, "");
  const shown = [
    ...[...html.matchAll(/>([^<]+)</g)].map((m) => m[1]),
    ...[...html.matchAll(/(?:placeholder|aria-label|title)="([^"]+)"/g)].map(
      (m) => m[1],
    ),
  ].map((s) => s.trim().replace(/[ \n\t]+/g, " "));
  // Language names and the bilingual picker label stay as they are.
  for (const s of shown)
    if (
      /[çğıöşüÇĞİÖŞÜ]/.test(s) &&
      s !== "Türkçe" &&
      !Object.hasOwn(en, s)
    )
      missing.push("index.html: " + s);
  assert.deepEqual(missing, []);
});
test("language switches both ways and rejects unknown values", () => {
  assert.equal(locale.tr("Hazır"), "Hazır");
  locale.set("en");
  assert.equal(locale.tr("Hazır"), "Ready");
  assert.equal(locale.tr("not in the dictionary"), "not in the dictionary");
  locale.set("de");
  assert.equal(locale.get(), "tr");
});
