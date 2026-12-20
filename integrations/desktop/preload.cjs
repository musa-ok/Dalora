const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desk", {
  history: () => ipcRenderer.invoke("history"),
  erase: () => ipcRenderer.invoke("erase"),
  remove: (dir) => ipcRenderer.invoke("remove-tree", dir),
  orchestrate: (cwd, task, tests, heal) =>
    ipcRenderer.invoke("orchestrate", cwd, task, tests, heal),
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
