import type { EngineInterface, Register } from 'claude-code'

// Commands that can close or replace a running app: publishes, installs, kills, exits, scripts.
const CLOSES = /publish|deploy|release|install|stop-process|taskkill|\bkill\b|--exit|closemainwindow|\.(ps1|cmd|bat)\b/i
// Commands checked at all: a build doesn't count as closing, but an app that vanishes during one is still asked about.
const RISKY = new RegExp(`${CLOSES.source}|build|dotnet|msbuild|npm|cargo|python`, 'i')

// Paths (relative to Projects) of every running program that was started from a project folder.
const LIST =
  "$r = Join-Path $env:USERPROFILE 'Music\\Claude\\Projects'; " +
  'Get-Process | Where-Object { $_.Path -like "$r\\*" } | ForEach-Object { $_.Path.Substring($r.Length + 1) } | Sort-Object -Unique'

async function running($: EngineInterface): Promise<string[] | null> {
  const r = await $.process.run(['powershell', '-NoProfile', '-Command', LIST], { timeoutMs: 15_000 }).catch(() => null)
  return r && r.exitCode === 0 ? r.stdout.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : null
}

const project = (path: string) => path.split('\\')[0].toLowerCase()

/** Programs running before that have nothing from their project running after (a new version counts as back). */
export function closed(before: string[], after: string[]): string[] {
  const alive = new Set(after.map(project))
  return before.filter(path => !alive.has(project(path)))
}

/** Whether the command did it: it can close something, and it names this app or runs from inside its project. */
export function aimed(command: string, cwd: string, path: string): boolean {
  if (!CLOSES.test(command)) return false
  const names = [project(path), path.split('\\').pop()!.replace(/\.exe$/i, '')]
  return (
    names.some(n => new RegExp(`(?<!\\w)${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`, 'i').test(command)) ||
    `${cwd}\\`.replace(/\//g, '\\').toLowerCase().includes(`\\music\\claude\\projects\\${project(path)}\\`)
  )
}

const listed = (gone: string[]) => gone.map(p => `Projects\\${p}`).join(', ')

export function message(gone: string[], isSubagent: boolean): string {
  const what = `restart-check: this command closed ${listed(gone)}, and nothing from that project is running now. `
  // Subagents can't start the owner's apps, so the main chat does it.
  if (isSubagent) return `${what}Don't start it. Unless it was a test copy you started, put this in your report so the main chat restarts it.`
  return (
    what +
    'If the owner was running it (not a test copy you started this session), the rules say to start the new version again now, ' +
    'without asking: through WMI Win32_Process Create so it outlives the command, with the same arguments it normally runs with (for example --tray), ' +
    'then tell the owner it was restarted.'
  )
}

export function unclear(gone: string[], isSubagent: boolean): string {
  const seen =
    `restart-check: ${listed(gone)} was running before this command and isn't now, but it isn't clear that the command ` +
    "closed it (the owner may have). Don't start it, and don't say the command closed it. "
  const ask = 'the owner through the question box (AskUserQuestion) whether they closed it, offering to start it again'
  return isSubagent
    ? `${seen}Unless it was a test copy you started, put this in your report and say there that the main chat should ask ${ask}.`
    : `${seen}Unless it was a test copy you started this session, ask ${ask}.`
}

export const register: Register = on => {
  for (const tool of ['Bash', 'PowerShell'] as const) {
    on('tool.call', { tool }, async ($, e, next) => {
      // shortcut: a background command finishes later, so it isn't checked.
      if (e.run_in_background || !RISKY.test(e.command)) return next(e)
      const before = await running($)
      // Read before the command runs, which may move it.
      const cwd = await $.session.cwd().catch(() => '')
      const ran = await next(e)
      if (!before?.length || ran.deny !== undefined) return ran
      const after = await running($)
      const gone = after ? closed(before, after) : []
      if (!gone.length) return ran
      const ours = gone.filter(path => aimed(e.command, cwd, path))
      const other = gone.filter(path => !ours.includes(path))
      const isSubagent = e.agentId !== undefined
      const notes = [...(ours.length ? [message(ours, isSubagent)] : []), ...(other.length ? [unclear(other, isSubagent)] : [])]
      return { ...ran, context: [...(ran.context ?? []), ...notes] }
    })
  }
}
