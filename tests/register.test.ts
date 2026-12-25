import { expect, test } from 'claude-code/testing'
import { aimed, closed } from '../hooks/register'

const running = (lists: string[][]) => {
  let i = 0
  return () => ({ value: { exitCode: 0, stdout: (lists[Math.min(i++, lists.length - 1)] ?? []).join('\r\n'), stderr: '' } })
}

test('a build that closes a running app and leaves it closed is flagged', async ($, on) => {
  on('process.run', running([['GraveShift\\dist\\GraveShift.exe'], []]))
  on('tool.call', () => ({ result: { stdout: 'Done', stderr: '', interrupted: false } }))
  on('session.cwd', () => ({ value: `${PROJECTS}\\GraveShift` }))

  const ran = await $.tool.call({ tool: 'PowerShell', command: '.\\publish.ps1' })
  expect(ran.context?.join(' ') ?? '').toContain('this command closed Projects\\GraveShift\\dist\\GraveShift.exe')
})

test('a restarted app, even from another folder of the same project, is not flagged', async ($, on) => {
  on('process.run', running([['GraveShift\\Versions\\Archive\\GraveShift-1.1.0.exe'], ['GraveShift\\dist\\GraveShift.exe']]))
  on('tool.call', () => ({ result: { stdout: 'Done', stderr: '', interrupted: false } }))

  const ran = await $.tool.call({ tool: 'PowerShell', command: '.\\publish.ps1' })
  expect(ran.context ?? []).toEqual([])
})

test('ordinary commands are not checked', async ($, on) => {
  let calls = 0
  on('process.run', () => { calls++; return { value: { exitCode: 0, stdout: '', stderr: '' } } })
  on('tool.call', () => ({ result: { stdout: '', stderr: '', interrupted: false } }))

  await $.tool.call({ tool: 'Bash', command: 'git status' })
  expect(calls).toBe(0)
})

test('closed compares by project folder', () => {
  expect(closed(['A\\a.exe', 'B\\b.exe'], ['a\\other.exe'])).toEqual(['B\\b.exe'])
})

const PROJECTS = 'D:\\Music\\Claude\\Projects'
const SCRIBER = 'Scriber\\Scriber.exe'
const FILEHUB = 'FileHub\\FileHub.exe'

/** Runs one command during which `gone` stop running, and returns what Claude is told. */
async function told($: any, on: any, gone: string[], command: string, more: { cwd?: string; agentId?: string } = {}) {
  on('process.run', running([gone, []]))
  on('session.cwd', () => ({ value: more.cwd ?? PROJECTS }))
  on('tool.call', () => ({ result: { stdout: 'Done', stderr: '', interrupted: false } }))
  const ran = await $.tool.call({ tool: 'PowerShell', command, ...(more.agentId ? { agentId: more.agentId } : {}) })
  return (ran.context ?? []) as string[]
}

test('publishing one app while another vanishes: the other is unclear', async ($, on) => {
  const notes = await told($, on, [SCRIBER], `${PROJECTS}\\FileHub\\publish.ps1`)
  expect(notes.length).toBe(1)
  expect(notes[0]).toContain("isn't clear")
  expect(notes[0]).toContain('AskUserQuestion')
  expect(notes[0]).not.toContain('this command closed')
})

test('stopping an app by name is the command closing it', async ($, on) => {
  const notes = await told($, on, [SCRIBER], 'Stop-Process -Name scriber')
  expect(notes.join(' ')).toContain('this command closed Projects\\Scriber\\Scriber.exe')
})

test('a script run from inside the project is the command closing it', async ($, on) => {
  const notes = await told($, on, [SCRIBER], '.\\publish.ps1', { cwd: `${PROJECTS}\\Scriber\\tools` })
  expect(notes.join(' ')).toContain('this command closed')
})

test('a command that cannot close anything stays unclear even inside the project', async ($, on) => {
  const notes = await told($, on, [SCRIBER], 'dotnet build Scriber', { cwd: `${PROJECTS}\\Scriber` })
  expect(notes.join(' ')).toContain("isn't clear")
})

test('one command with both kinds reports each', async ($, on) => {
  const notes = await told($, on, [FILEHUB, SCRIBER], 'FileHub.exe --exit')
  expect(notes.length).toBe(2)
  expect(notes[0]).toContain('this command closed Projects\\FileHub\\FileHub.exe,')
  expect(notes[0]).not.toContain('Scriber')
  expect(notes[1]).toContain('Projects\\Scriber\\Scriber.exe')
  expect(notes[1]).not.toContain('FileHub')
})

test('a subagent is told to report an unclear one, not to ask or start it', async ($, on) => {
  const notes = await told($, on, [SCRIBER], '.\\publish.ps1', { agentId: 'a1' })
  expect(notes.join(' ')).toContain('put this in your report')
  expect(notes.join(' ')).toContain('the main chat should ask')
  expect(notes.join(' ')).toContain("Don't start it")
})

test('a subagent that closed an app is told to leave the restart to the main chat', async ($, on) => {
  const notes = await told($, on, [SCRIBER], 'Stop-Process -Name Scriber', { agentId: 'a1' })
  expect(notes.join(' ')).toContain('this command closed')
  expect(notes.join(' ')).toContain("Don't start it")
  expect(notes.join(' ')).toContain('so the main chat restarts it')
  expect(notes.join(' ')).not.toContain('start the new version')
})

test('names match as whole words only', () => {
  expect(aimed('taskkill /IM FileHub.exe', PROJECTS, 'Hub\\Hub.exe')).toBe(false)
  expect(aimed('taskkill /IM Hub.exe', PROJECTS, 'Hub\\Hub.exe')).toBe(true)
})
