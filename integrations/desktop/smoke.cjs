const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async (win) => {
  const js = (code) =>
    win.webContents.executeJavaScript(code).catch((e) => {
      console.error(code);
      throw e;
    });
  const until = async (code) => {
    for (let i = 0; i < 80; i++) {
      if (await js(code)) return;
      await wait(200);
    }
    throw Error(code);
  };
  await js("el('project').click()");
  await until(
    "worktrees.length===3 && document.body.innerText.includes('FAIL')",
  );
  for (const [name, n] of [
    ["codex", 1],
    ["claude", 2],
  ]) {
    await js(
      "launch('" + name + "',worktrees[" + n + "].path);el('start').click()",
    );
    await until("sessions.size===" + n);
  }
  await until(
    "[...sessions.values()].every(s=>!s.done && Array.from({length:s.term.rows},(_,i)=>s.term.buffer.active.getLine(i)?.translateToString(true)).join('').trim().length>0)",
  );
  await until(
    "other?.id===1 && current.id===2 && current.cwd!==other.cwd && current.branch.startsWith('radar/') && other.branch.startsWith('radar/') && other.host.clientWidth>200 && current.host.clientWidth>200",
  );
  await js("show(sessions.get(1))");
  await until("current.id===1 && !current.host.hidden");
  await js("show()");
  await wait(300);
  console.log("Two PTYs active, switching works");
  await js("sessions.forEach(s=>desk.control(s.id,'stop'))");
  await until("[...sessions.values()].every(s=>s.done)");
  console.log("Both stopped");
};
