import { expect, test } from 'claude-code/testing'
import { closed } from '../hooks/register'

const running = (lists: string[][]) => {
  let i = 0
  return () => ({ value: { exitCode: 0, stdout: (lists[Math.min(i++, lists.length - 1)] ?? []).join('\r\n'), stderr: '' } })
}

test('a build that closes a running app and leaves it closed is flagged', async ($, on) => {
  on('process.run', running([['GraveShift\\dist\\GraveShift.exe'], []]))
  on('tool.call', () => ({ result: { stdout: 'Done', stderr: '', interrupted: false } }))

  const ran = await $.tool.call({ tool: 'PowerShell', command: '.\\publish.ps1' })
  expect(ran.context?.join(' ') ?? '').toContain('Projects\\GraveShift\\dist\\GraveShift.exe')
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
