// All the page may ask Electron for: open/close the chat bubble, the folder picker, a stroll, one screenshot,
// Swell's cursor (point at a spot, do it after the user says yes, or cancel), and the teach-mode step key.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("companion", {
  setOpen: (open) => ipcRenderer.send("companion:open", Boolean(open)),
  pickFolder: () => ipcRenderer.invoke("companion:pick-folder"),
  walk: () => ipcRenderer.send("companion:walk"),
  look: () => ipcRenderer.invoke("companion:look"),
  point: (a) => ipcRenderer.invoke("companion:point", a),
  act: () => ipcRenderer.invoke("companion:act"),
  cancel: () => ipcRenderer.send("companion:cancel"),
  stopKeyWorks: () => ipcRenderer.invoke("companion:stop-key"),
  teach: (on) => ipcRenderer.invoke("companion:teach", Boolean(on)),
  onTeachStep: (cb) => {
    const h = () => cb();
    ipcRenderer.on("companion:teach-step", h);
    return () => ipcRenderer.removeListener("companion:teach-step", h);
  },
  onStopped: (cb) => {
    const h = () => cb();
    ipcRenderer.on("companion:stopped", h);
    return () => ipcRenderer.removeListener("companion:stopped", h);
  },
});
