const path = require("node:path");
module.exports =
  process.versions.electron && require("electron").app.isPackaged
    ? path.join(process.resourcesPath, "radar")
    : path.resolve(__dirname, "../../bin/radar");
