# The install section on /request

This document gives the rules for the install commands and the reason for each rule.

- **Do not write to the clipboard from a script.** "ClickFix" pages put a command on the clipboard
  and tell the visitor to open PowerShell and paste it. Security tools look for that pattern.
  The commands are plain text. One click selects a full line, and the visitor copies it.
- **Do not add steps.** Do not tell the visitor to open the Start Menu, to paste or to press Enter
  (owner decision, 2026-12-26). The label gives the system, and that is enough.
- **Do not add a note below the commands** (owner decision, 2026-12-26: too much small text). The
  address in each command opens the script as text.
- **Keep `https://` in the commands.** Without it, the first request goes over plain HTTP.
- **The size comes from the longest command.** The Linux line has 44 characters at 0.6 em each. If you
  change a command, make sure that it fits at 320, 1024 and 1440 px.
