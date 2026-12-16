"""Nightly copy of the live database, newest 7 kept. Cron on brain-srv."""
import pathlib, sqlite3, time
src = pathlib.Path(__file__).resolve().parent.parent / 'packages/api/data/dirmegle.db'
out = pathlib.Path.home() / 'db-backups/dirmegle'
out.mkdir(parents=True, exist_ok=True)
dst = sqlite3.connect(out / time.strftime('dirmegle-%Y%m%d.db'))
sqlite3.connect(f'file:{src}?mode=ro', uri=True).backup(dst)
assert dst.execute('PRAGMA integrity_check').fetchone() == ('ok',)
dst.close()
for old in sorted(out.glob('dirmegle-*.db'))[:-7]:
    old.unlink()
