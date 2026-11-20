import type { EngineInterface, Register } from 'claude-code'

// Commands that can close or replace a running app: builds, publishes, installs, kills, scripts.
const RISKY = /publish|build|deploy|release|install|stop-process|taskkill|\bkill\b|\.ps1|\.cmd|\.bat|dotnet|msbuild|npm|cargo|python/i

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

export function message(gone: string[]): string {
  const list = gone.map(p => `Projects\\${p}`).join(', ')
  return (
    `restart-check: this command closed ${list}, and nothing from that project is running now. ` +
    'If the owner was running it (not a test copy you started this session), the rules say to start the new version again now, ' +
    'without asking: through WMI Win32_Process Create so it outlives the command, with the same arguments it normally runs with (for example --tray), ' +
    'then tell the owner it was restarted.'
  )
}

export const register: Register = on => {
  for (const tool of ['Bash', 'PowerShell'] as const) {
    on('tool.call', { tool }, async ($, e, next) => {
      // shortcut: a background command finishes later, so it isn't checked.
      if (e.run_in_background || !RISKY.test(e.command)) return next(e)
      const before = await running($)
      const ran = await next(e)
      if (!before?.length || ran.deny !== undefined) return ran
      const after = await running($)
      const gone = after ? closed(before, after) : []
      return gone.length ? { ...ran, context: [...(ran.context ?? []), message(gone)] } : ran
    })
  }
}
