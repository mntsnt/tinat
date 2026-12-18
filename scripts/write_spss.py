#!/usr/bin/env python3
import json
import sys
import tempfile
from pathlib import Path

import pandas as pd
import pyreadstat


def build_dataframe(payload):
    columns = payload["columns"]
    rows = payload["rows"]
    data = {}
    value_labels = {}
    variable_measure = {}
    variable_format = {}

    for index, column in enumerate(columns):
        values = [row[index] for row in rows]
        kind = column["type"]
        name = column["name"]

        if kind == "categorical":
            data[name] = pd.Series(values, dtype="float64")
            value_labels[name] = {
                level["code"]: level["label"] for level in column["levels"]
            }
            variable_measure[name] = "nominal"
        elif kind == "number":
            data[name] = pd.Series(values, dtype="float64")
            variable_measure[name] = "scale"
        elif kind in ("date", "datetime"):
            converted = pd.to_datetime(values, errors="coerce", utc=True)
            data[name] = converted.tz_localize(None)
            variable_measure[name] = "scale"
            variable_format[name] = "DATE11" if kind == "date" else "DATETIME20"
        else:
            data[name] = pd.Series(values, dtype="object")
            variable_measure[name] = "nominal"

    frame = pd.DataFrame(data)
    labels = {column["name"]: column["label"] for column in columns}
    return frame, labels, value_labels, variable_measure, variable_format


def main():
    payload = json.load(sys.stdin)
    frame, labels, value_labels, variable_measure, variable_format = build_dataframe(
        payload
    )
    with tempfile.TemporaryDirectory(prefix="tinat-spss-export-") as directory:
        output_path = Path(directory) / "dataset.sav"
        pyreadstat.write_sav(
            frame,
            str(output_path),
            column_labels=labels,
            variable_value_labels=value_labels,
            variable_measure=variable_measure,
            variable_format=variable_format,
            file_label="Tinat de-identified research dataset",
        )
        sys.stdout.buffer.write(output_path.read_bytes())


if __name__ == "__main__":
    main()
