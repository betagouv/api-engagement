#!/usr/bin/env python3
"""Generic GET for Scaleway API (read-only)."""

import argparse

from scw_http import print_json, request_json


def parse_query(values):
    params = {}
    for item in values or []:
        if "=" not in item:
            raise ValueError(f"Invalid query param: {item} (expected key=value)")
        key, value = item.split("=", 1)
        params[key] = value
    return params


def main():
    parser = argparse.ArgumentParser(description="GET any Scaleway API endpoint")
    parser.add_argument("path", help="API path, e.g. /rdb/v1/regions/{region}/instances")
    parser.add_argument(
        "--query",
        action="append",
        default=[],
        help="Query param as key=value (repeatable)",
    )
    args = parser.parse_args()
    params = parse_query(args.query)
    data = request_json(args.path, params=params or None)
    if data is not None:
        print_json(data)


if __name__ == "__main__":
    main()
