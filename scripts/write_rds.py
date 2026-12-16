#!/usr/bin/env python3
import json
import sys
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd
import rdata
from rdata.conversion.to_r import DEFAULT_CLASS_MAP, build_r_object
from rdata.missing import R_FLOAT_NA, R_INT_NA
from rdata.parser import RObjectType


def object_with_attributes(r_object, attributes, converter):
    return build_r_object(
        r_object.info.type,
        value=r_object.value,
        is_object="class" in attributes,
        attributes=converter.convert_to_r_attributes(attributes),
    )


def column_to_r_object(values, spec, converter):
    kind = spec["kind"]
    label = spec["label"]

    if kind == "categorical":
        levels = spec["levels"]
        value_to_code = {
            value: index + 1
            for index, level in enumerate(levels)
            for value in level["values"]
        }
        encoded = []
        for value in values:
            if value is None:
                encoded.append(R_INT_NA)
                continue
            code = value_to_code.get(str(value))
            if code is None:
                raise ValueError(f"Unmapped factor value in {spec['name']}")
            encoded.append(code)

        vector = converter.convert_to_r_object(
            np.asarray(encoded, dtype=np.int32)
        )
        classes = ["ordered", "factor"] if spec["ordered"] else ["factor"]
        return object_with_attributes(
            vector,
            {
                "levels": np.asarray(
                    [level["label"] for level in levels], dtype="U"
                ),
                "class": np.asarray(classes, dtype="U"),
                "label": label,
            },
            converter,
        )

    if kind == "number":
        encoded = np.asarray(
            [R_FLOAT_NA if value is None else float(value) for value in values],
            dtype=np.float64,
        )
        vector = converter.convert_to_r_object(encoded)
        return object_with_attributes(vector, {"label": label}, converter)

    if kind == "date":
        from datetime import date

        epoch = date(1970, 1, 1)
        encoded = np.asarray(
            [
                R_FLOAT_NA
                if value is None
                else float((date.fromisoformat(value) - epoch).days)
                for value in values
            ],
            dtype=np.float64,
        )
        vector = converter.convert_to_r_object(encoded)
        return object_with_attributes(
            vector, {"class": "Date", "label": label}, converter
        )

    if kind == "datetime":
        from datetime import datetime, timezone

        encoded_values = []
        for value in values:
            if value is None:
                encoded_values.append(R_FLOAT_NA)
                continue
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            encoded_values.append(parsed.timestamp())
        vector = converter.convert_to_r_object(
            np.asarray(encoded_values, dtype=np.float64)
        )
        return object_with_attributes(
            vector,
            {
                "class": np.asarray(["POSIXct", "POSIXt"], dtype="U"),
                "tzone": "UTC",
                "label": label,
            },
            converter,
        )

    string_values = np.asarray(
        [None if value is None else str(value) for value in values],
        dtype=object,
    )
    vector = converter.convert_to_r_object(string_values)
    return object_with_attributes(vector, {"label": label}, converter)


def dataframe_constructor(data, converter):
    columns = data.attrs["r_export_columns"]
    rows = data.attrs["r_export_rows"]
    r_columns = []
    for index, spec in enumerate(columns):
        values = [row[index] for row in rows]
        r_columns.append(column_to_r_object(values, spec, converter))

    row_count = len(rows)
    attributes = converter.convert_to_r_attributes(
        {
            "names": np.asarray([column["name"] for column in columns], dtype="U"),
            "class": "data.frame",
            "row.names": np.asarray([R_INT_NA, -row_count], dtype=np.int32),
        }
    )
    return build_r_object(
        RObjectType.VEC,
        value=r_columns,
        is_object=True,
        attributes=attributes,
    )


def main():
    payload = json.load(sys.stdin)
    columns = payload["columns"]
    rows = payload["rows"]
    frame = pd.DataFrame(
        {column["name"]: pd.Series(dtype=object) for column in columns}
    )
    frame.attrs["r_export_columns"] = columns
    frame.attrs["r_export_rows"] = rows

    constructors = dict(DEFAULT_CLASS_MAP)
    constructors[pd.DataFrame] = dataframe_constructor
    with tempfile.TemporaryDirectory(prefix="tinat-r-export-") as directory:
        output_path = Path(directory) / "dataset.rds"
        rdata.write_rds(
            output_path,
            frame,
            compression=None,
            constructor_dict=constructors,
        )
        sys.stdout.buffer.write(output_path.read_bytes())


if __name__ == "__main__":
    main()
