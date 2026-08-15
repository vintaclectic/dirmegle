# DirMegle — ONE Codebase, One Path (the drift fix)

**Decision:** Lord Vinta, task XQDPW7G — *"Make one a symlink to the other"* +
*"Eliminates drift permanently."* Executed 2026-08-14.

## The layout

```
/mnt/c/Users/VINTA/Documents/Code/dirmegle   <-- THE REAL TREE (canonical)
/home/vinta/dirmegle -> /mnt/c/Users/VINTA/Documents/Code/dirmegle   (symlink)
```

Both paths are the **same inode**. There is no second copy, so the two trees can
never diverge again. Edit from either path; it is one directory.

## Why Windows-side is the real tree (not WSL)

The intervention doc proposed `rm -rf` on the Windows tree and symlinking it to
WSL. That direction would have destroyed production. The Windows tree holds
three things that exist NOWHERE else:

1. **The live database** — `packages/api/data/dirmegle.db` (196+ real users,
   actively written). It is NOT in git.
2. **All secrets** — root `.env` (incl. `GROWTH_TRICKLE`), `packages/frontend/.env`,
   `.env.production`, `packages/mobile/.env`. None are in git.
3. **All four PM2 services** — `dirmegle-api`, `dirmegle-frontend`,
   `dirmegle-signaling`, `dirmegle-hostbots` all run from these paths.

The old WSL tree, by contrast, contained a **stale empty database (0 users)**.
Pointing PM2 at it would have silently swapped the live 196-user DB for an empty
one — users would find their accounts "gone" while the real data sat orphaned.

**Rule: the canonical tree is the one holding the live DB and the secrets.**

## Startup is SLOW — do not mistake it for a crash

`dirmegle-api` takes **~60 seconds** to bind port 4500, because SQLite
initializes across the `/mnt/c` DrvFs mount. During that window `curl` returns
`HTTP 000` and the port is unbound. **This is normal.** Wait a full minute
before concluding a restart failed; a previous session burned tokens chasing
this as a phantom bug.

## Verify after any restart

```bash
pm2 restart dirmegle-api --update-env
sleep 60
curl -s http://localhost:4500/api/growth/pulse   # expect HTTP 200 + JSON
grep -a "\[growth\]" logs/api-out.log | tail -2  # expect "trickle campaign ARMED"
```

## Backups taken during this migration

`/home/vinta/.council-worktrees/backups/dirmegle-env-20260814-230755/`
- all 7 secret files
- `db/dirmegle.db` — verified `integrity_check = ok`, 196 users
- `wsl-stale/` — the old empty WSL db, archived for reference

The pre-symlink WSL tree was **moved, not deleted**:
`/home/vinta/.dirmegle-replaced-by-symlink-20260814-230902/`

## Undo (fully reversible)

```bash
rm /home/vinta/dirmegle
mv /home/vinta/.dirmegle-replaced-by-symlink-20260814-230902 /home/vinta/dirmegle
```
