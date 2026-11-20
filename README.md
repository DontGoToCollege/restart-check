# restart-check

A small mod for Claude Code. When Claude runs a build, publish or install command, restart-check
notes which of your apps are running from your project folders (`Music\Claude\Projects`) before
and after. If the command closed one and nothing from that project is running again, Claude is
told straight away, so it starts the new version instead of leaving the app closed.

It shows nothing on screen. It only adds a note to Claude after such a command, and only for
apps started from inside a project folder. Commands run in the background aren't checked.

## Install

In Claude Code:

```
/plugin marketplace add DontGoToCollege/restart-check
/plugin install restart-check@restart-check
```

## License

MIT: free for anyone to use, change and share. See [LICENSE](LICENSE).
