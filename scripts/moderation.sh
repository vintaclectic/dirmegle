#!/usr/bin/env bash
# Opens the DirMegle report desk, already signed in. Key comes from the vault.
exec ~/.claude/council-loop/bin/vintkey exec dirmegle:owner-token=KEY -- \
  sh -c 'cmd.exe /c start "" "https://dirmegle.com/moderation#key=$KEY" 2>/dev/null'
