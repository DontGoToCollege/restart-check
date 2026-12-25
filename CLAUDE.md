# restart-check: notes for Claude

Enforces the rule "when a new build replaces an app the owner is running, close it, swap in the new version and start it again". Made 2026-11-20 after GraveShift's publish.ps1 killed the owner's running copy and Claude never restarted it.

- How: a `tool.call` hook on Bash and PowerShell. For commands matching `RISKY` (builds, publish, install, kill, scripts), it lists processes whose path is under `%USERPROFILE%\Music\Claude\Projects` before and after, and adds `context` notes for those whose project has nothing running afterwards (a new version from another folder of the same project counts as restarted).
- A note says the command closed an app only if it matches `CLOSES` and names its project or exe, or starts inside the project (`$.session.cwd()`). Otherwise the owner may have, so it says to ask (a subagent: report it). A subagent is never told to start an app.
- Check: `claude plugin validate .` and `claude plugin test .` (tests stub `process.run`). The real listing can be tried from PowerShell with the `LIST` script.
- Known gaps: background commands aren't checked; apps run from outside `Projects` aren't seen.
- Release: raise `version` in `.claude-plugin/plugin.json` for every change (installed copies only update when it changes), push. It's listed in claude-rules `plugins.json` with `autoUpdate`.
