CREATE TABLE IF NOT EXISTS routes (
  course  TEXT NOT NULL,
  runner  TEXT NOT NULL,
  grp     TEXT,
  leg     INTEGER NOT NULL,
  variant TEXT NOT NULL,
  custom  TEXT,
  ts      INTEGER NOT NULL,
  PRIMARY KEY (course, runner, leg)
);
CREATE INDEX IF NOT EXISTS routes_course ON routes(course);
CREATE TABLE IF NOT EXISTS routes_log (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  course  TEXT, runner TEXT, ts INTEGER, payload TEXT
);
