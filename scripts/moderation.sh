#!/usr/bin/env bash
# Opens the DirMegle report desk, already signed in. Key comes from the vault.
cd /mnt/c
exec ~/.claude/council-loop/bin/vintkey exec dirmegle:owner-token=KEY -- \
  sh -c '/mnt/c/Windows/System32/cmd.exe /c start "" "https://dirmegle.com/moderation#key=$KEY"'
