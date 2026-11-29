"""Summarize sampled R5B mask batches; not a frame or GPU profiler."""
import argparse
import hashlib
import json
import re
import statistics
from pathlib import Path

PATTERN = re.compile(r'f:(\d+)> \[CV_M2_R5B\] compared=(\d+) dirty=(\d+) maskMs=([\d.eE+-]+) eye=([\d.eE+-]+)')


def audit(raw):
    rows = [(int(f), int(c), int(d), float(ms), float(eye))
            for f, c, d, ms, eye in PATTERN.findall(raw.decode('utf-8', errors='replace'))]
    if not rows:
        raise ValueError('No R5B mask batches found')
    if any(b[0] < a[0] for a, b in zip(rows, rows[1:])):
        raise ValueError('Frame counter restarted; analyze one session at a time')
    crossing, other = [], []
    for a, b in zip(rows, rows[1:]):
        (crossing if (a[4] >= 0) != (b[4] >= 0) else other).append(b)

    def summarize(group):
        compared = sum(r[1] for r in group)
        dirty = sum(r[2] for r in group)
        return dict(batches=len(group), compared=compared, dirty=dirty,
                    dirty_fraction=dirty / compared if compared else None,
                    median_mask_ms=statistics.median(r[3] for r in group) if group else None,
                    max_mask_ms=max((r[3] for r in group), default=None),
                    median_dirty=statistics.median(r[2] for r in group) if group else None)

    return dict(sha256=hashlib.sha256(raw).hexdigest(),
                all=summarize(rows), initial=summarize(rows[:1]),
                sampled_crossings=summarize(crossing), other=summarize(other),
                crossing_frames=[r[0] for r in crossing])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('log', type=Path)
    args = parser.parse_args()
    print(json.dumps(audit(args.log.read_bytes()), indent=2))
