"""Create a local development snapshot from the authorized workbook."""
import argparse
import json
from datetime import date, datetime, time, timedelta
from pathlib import Path

from openpyxl import load_workbook


def normalize(value):
    if isinstance(value, datetime):
        return value.isoformat(timespec="seconds")
    if isinstance(value, (date, time)):
        return value.isoformat()
    if isinstance(value, timedelta):
        return value.total_seconds() / 60
    return value


def read(path):
    for sheet in load_workbook(path, read_only=True, data_only=True):
        rows = iter(sheet.values)
        headers = next(rows)
        identifiers = set()
        for row in rows:
            data = {key: normalize(value) for key, value in zip(headers, row) if key}
            if not any(value is not None for value in data.values()):
                continue
            key = data[headers[0]]
            if key is None or str(key) in identifiers:
                raise ValueError(f"Missing or duplicate key in {sheet.title}")
            identifiers.add(str(key))
            yield {"source": sheet.title, "id": str(key), "data": data}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("workbook", type=Path)
    args = parser.parse_args()
    target = Path("private/snapshot.json")
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(list(read(args.workbook)), ensure_ascii=False), encoding="utf-8")
