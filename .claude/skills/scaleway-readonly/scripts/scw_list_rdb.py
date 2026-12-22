#!/usr/bin/env python3
"""List RDB instances with optional local filters (read-only)."""

import argparse

from scw_http import print_json, request_json, scw_context


def filter_instances(instances, project_id=None, name_contains=None, tag=None):
    filtered = []
    for item in instances:
        if project_id and item.get("project_id") != project_id:
            continue
        if name_contains and name_contains.lower() not in (item.get("name") or "").lower():
            continue
        if tag:
            tags = item.get("tags") or []
            if tag not in tags:
                continue
        filtered.append(item)
    return filtered


def main():
    parser = argparse.ArgumentParser(description="List Scaleway RDB instances")
    parser.add_argument("--project-id", help="Filter by project_id (local filter)")
    parser.add_argument("--name-contains", help="Filter by name substring")
    parser.add_argument("--tag", help="Filter by exact tag")
    args = parser.parse_args()

    ctx = scw_context()
    data = request_json(f"/rdb/v1/regions/{ctx['region']}/instances")
    instances = data.get("instances", []) if isinstance(data, dict) else []
    filtered = filter_instances(
        instances,
        project_id=args.project_id or ctx.get("project_id"),
        name_contains=args.name_contains,
        tag=args.tag,
    )
    print_json({"instances": filtered})


if __name__ == "__main__":
    main()
