const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desk", {
  words: ipcRenderer.sendSync("words"),
  language: (value) => ipcRenderer.sendSync("language", value),
  history: () => ipcRenderer.invoke("history"),
  erase: () => ipcRenderer.invoke("erase"),
  remove: (dir) => ipcRenderer.invoke("remove-tree", dir),
  orchestrate: (...args) => ipcRenderer.invoke("orchestrate", ...args),
  installed: () => ipcRenderer.invoke("installed"),
  progress: (fn) => ipcRenderer.on("progress", (_, k, m) => fn(k, m)),
  abort: () => ipcRenderer.send("abort-job"),
  launch: (name, cwd, isolate) =>
    ipcRenderer.invoke("launch", name, cwd, isolate),
  note: (fn) => ipcRenderer.on("note", (_, msg) => fn(msg)),
  control: (...args) => ipcRenderer.send("control", ...args),
  terminal: (fn) => ipcRenderer.on("terminal", (_, ...args) => fn(...args)),
  choose: () => ipcRenderer.send("choose"),
  watch: (dirty) => ipcRenderer.send("watch", dirty),
  listen: (fn) => ipcRenderer.on("event", (_, event) => fn(event)),
});
