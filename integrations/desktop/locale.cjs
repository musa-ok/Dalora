const en = require("./en.json");
let language = "tr";
module.exports = {
  get: () => language,
  set: (value) => {
    language = value === "en" ? "en" : "tr";
  },
  tr: (key) => (language === "en" ? (en[key] ?? key) : key),
};
