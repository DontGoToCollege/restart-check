# restart-check

A small mod for Claude Code. When Claude runs a build, publish or install command, restart-check
notes which of your apps are running from your project folders (`Music\Claude\Projects`) before
and after. If one is gone and nothing from that project is running again, Claude is told straight
away. When the command closed it (it can close things, and names that app or runs from its
folder), Claude starts the new version. When that's unclear, because you may have closed it
yourself, Claude asks you instead.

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
