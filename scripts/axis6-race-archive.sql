-- Additive research schema; do not apply to production.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS axis_race_days (race_date TEXT PRIMARY KEY CHECK(length(race_date)=8 AND race_date NOT GLOB '*[^0-9]*'));
CREATE TABLE IF NOT EXISTS axis_race_events (
 race_date TEXT NOT NULL REFERENCES axis_race_days(race_date), venue INTEGER NOT NULL CHECK(venue BETWEEN 1 AND 24), race_number INTEGER NOT NULL CHECK(race_number BETWEEN 1 AND 12), grade TEXT, deadline_at TEXT,
 PRIMARY KEY(race_date,venue,race_number));
CREATE TABLE IF NOT EXISTS axis_racers (racer_id INTEGER PRIMARY KEY CHECK(racer_id>0), racer_name TEXT);
CREATE TABLE IF NOT EXISTS axis_race_entries (
 race_date TEXT NOT NULL, venue INTEGER NOT NULL, race_number INTEGER NOT NULL, boat INTEGER NOT NULL CHECK(boat BETWEEN 1 AND 6), racer_id INTEGER NOT NULL REFERENCES axis_racers(racer_id),
 PRIMARY KEY(race_date,venue,race_number,boat), UNIQUE(race_date,venue,race_number,racer_id),
 FOREIGN KEY(race_date,venue,race_number) REFERENCES axis_race_events(race_date,venue,race_number));
CREATE INDEX IF NOT EXISTS axis_entries_racer ON axis_race_entries(racer_id,race_date,venue,race_number);
CREATE TABLE IF NOT EXISTS axis_race_snapshots (
 race_date TEXT NOT NULL, venue INTEGER NOT NULL, race_number INTEGER NOT NULL, boat INTEGER NOT NULL, captured_at TEXT NOT NULL, cutoff_at TEXT NOT NULL, source TEXT NOT NULL, version TEXT NOT NULL, payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
 CHECK(julianday(captured_at) IS NOT NULL AND julianday(cutoff_at) IS NOT NULL AND julianday(captured_at)<julianday(cutoff_at)),
 PRIMARY KEY(race_date,venue,race_number,boat,captured_at,source,version),
 FOREIGN KEY(race_date,venue,race_number,boat) REFERENCES axis_race_entries(race_date,venue,race_number,boat));
CREATE TABLE IF NOT EXISTS axis_race_results (
 race_date TEXT NOT NULL, venue INTEGER NOT NULL, race_number INTEGER NOT NULL, verified_at TEXT NOT NULL, source TEXT NOT NULL, payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
 PRIMARY KEY(race_date,venue,race_number,verified_at,source),
 FOREIGN KEY(race_date,venue,race_number) REFERENCES axis_race_events(race_date,venue,race_number));
CREATE TABLE IF NOT EXISTS axis_prediction_history (
 prediction_id TEXT PRIMARY KEY NOT NULL, race_date TEXT NOT NULL, venue INTEGER NOT NULL, race_number INTEGER NOT NULL, method TEXT NOT NULL, version TEXT NOT NULL, captured_at TEXT NOT NULL, cutoff_at TEXT NOT NULL, payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
 CHECK(julianday(captured_at) IS NOT NULL AND julianday(cutoff_at) IS NOT NULL AND julianday(captured_at)<julianday(cutoff_at)),
 UNIQUE(prediction_id,race_date,venue,race_number),
 FOREIGN KEY(race_date,venue,race_number) REFERENCES axis_race_events(race_date,venue,race_number));
CREATE INDEX IF NOT EXISTS axis_prediction_race ON axis_prediction_history(race_date,venue,race_number,method,version,captured_at);
CREATE TABLE IF NOT EXISTS axis_morning_selections (
 race_date TEXT NOT NULL, batch_id TEXT NOT NULL, category TEXT NOT NULL CHECK(category IN ('main','upset','chaos')), rank INTEGER NOT NULL CHECK(rank BETWEEN 1 AND 20), venue INTEGER NOT NULL, race_number INTEGER NOT NULL, prediction_id TEXT NOT NULL, selected_at TEXT NOT NULL,
 PRIMARY KEY(race_date,batch_id,category,rank), UNIQUE(race_date,batch_id,category,venue,race_number),
 FOREIGN KEY(prediction_id,race_date,venue,race_number) REFERENCES axis_prediction_history(prediction_id,race_date,venue,race_number));
