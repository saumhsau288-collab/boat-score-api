#!/usr/bin/env python3
"""Offline racer aggregate backup/restore; no network, KV, D1 or live writes."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import zipfile

MAX_BYTES = 64 * 1024 * 1024
SOURCE_SCHEMA = "axis6_racer_profile_snapshot_v2"
ARCHIVE_SCHEMA = "axis6_racer_profile_backup_v1"

def sha(data):
    return hashlib.sha256(data).hexdigest()

def git_blob(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()

def summarize(data):
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError("invalid snapshot size")
    obj = json.loads(data)
    if obj.get("schema") != SOURCE_SCHEMA:
        raise ValueError("unsupported snapshot schema")
    fields = obj["fields"]
    rows = obj["rows"]
    if len(set(fields)) != len(fields) or not rows:
        raise ValueError("invalid columns or empty snapshot")
    i, j = fields.index("racerId"), fields.index("runs")
    ids = set()
    starts = 0
    for row in rows:
        if len(row) != len(fields):
            raise ValueError("invalid row length")
        rid, n = row[i], row[j]
        if not isinstance(rid, str) or not rid.isdigit() or rid in ids:
            raise ValueError("invalid or duplicate racer ID")
        if type(n) is not int or n <= 0:
            raise ValueError("invalid start count")
        ids.add(rid)
        starts += n
    c = obj["coverage"]
    if c["players"] != len(ids) or c["boats"] != starts or c["races"] * 6 != starts:
        raise ValueError("coverage mismatch")
    return {"racers": len(ids), "starts": starts, "races": c["races"],
            "observedStart": obj["observedStart"], "observedEnd": obj["observedEnd"]}

def manifest(data):
    return {"schema": ARCHIVE_SCHEMA, "sourceSchema": SOURCE_SCHEMA,
            "bytes": len(data), "sha256": sha(data), "gitBlob": git_blob(data),
            "coverage": summarize(data)}

def encode(data):
    m = manifest(data)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(m, sort_keys=True, indent=2))
        z.writestr("snapshot.json", data)
    return buf.getvalue()

def decode(archive, expected_blob=None):
    if not 0 < len(archive) <= MAX_BYTES:
        raise ValueError("invalid archive size")
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        if sorted(z.namelist()) != ["manifest.json", "snapshot.json"]:
            raise ValueError("unexpected or duplicate archive members")
        if z.getinfo("manifest.json").file_size > 16384 or z.getinfo("snapshot.json").file_size > MAX_BYTES:
            raise ValueError("oversized archive member")
        m = json.loads(z.read("manifest.json"))
        data = z.read("snapshot.json")
    if m != manifest(data):
        raise ValueError("manifest or snapshot mismatch")
    if expected_blob is not None and git_blob(data) != expected_blob:
        raise ValueError("trusted source blob mismatch")
    return data, m

def exclusive_write(path, data):
    path = Path(path)
    # Publish only a complete file; never replace an existing file or symlink.
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".racer-backup-", delete=False) as f:
        tmp = Path(f.name)
        try:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
            f.close()
            os.link(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)

def read_limited(path):
    with open(path, "rb") as f:
        data = f.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("input exceeds size limit")
    return data

def self_test(data, expected):
    archive = encode(data)
    restored, m = decode(archive, expected)
    assert restored == data
    assert m["sha256"] == sha(data)
    try:
        decode(archive, "0" * 40)
    except ValueError:
        pass
    else:
        raise AssertionError("wrong trusted blob accepted")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("manifest.json", json.dumps(m))
        z.writestr("snapshot.json", data + b" ")
    try:
        decode(buf.getvalue())
    except ValueError:
        pass
    else:
        raise AssertionError("modified snapshot accepted")
    obj = json.loads(data)
    obj["rows"].append(obj["rows"][0])
    try:
        encode(json.dumps(obj).encode())
    except ValueError:
        pass
    else:
        raise AssertionError("duplicate ID accepted")
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "restored.json"
        exclusive_write(p, restored)
        try:
            exclusive_write(p, b"overwrite")
        except FileExistsError:
            pass
        else:
            raise AssertionError("existing file overwritten")
        assert p.read_bytes() == data
    print("AXIS_RACER_BACKUP_SELF_TEST passed", json.dumps(m, sort_keys=True))

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("action", choices=["backup", "verify", "restore", "self-test"])
    p.add_argument("source")
    p.add_argument("destination", nargs="?")
    p.add_argument("--expected-blob")
    a = p.parse_args()
    data = read_limited(a.source)
    if a.action in ("backup", "self-test"):
        if a.expected_blob and git_blob(data) != a.expected_blob:
            raise ValueError("trusted source blob mismatch")
        if a.action == "self-test":
            self_test(data, a.expected_blob)
            return
        if not a.destination:
            p.error("destination required")
        archive = encode(data)
        _, m = decode(archive, a.expected_blob)
        exclusive_write(a.destination, archive)
    else:
        restored, m = decode(data, a.expected_blob)
        if a.action == "restore":
            if not a.destination:
                p.error("destination required")
            exclusive_write(a.destination, restored)
    print(json.dumps(m, sort_keys=True))

if __name__ == "__main__":
    main()
