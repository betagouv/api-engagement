#!/usr/bin/env python3
"""List Serverless Jobs resources (read-only)."""

import argparse

from scw_http import print_json, request_json, scw_context


def filter_items(items, project_id=None, name_contains=None):
    filtered = []
    for item in items:
        if project_id and item.get("project_id") != project_id:
            continue
        if name_contains and name_contains.lower() not in (item.get("name") or "").lower():
            continue
        filtered.append(item)
    return filtered


def main():
    parser = argparse.ArgumentParser(description="List Scaleway Serverless Jobs")
    parser.add_argument(
        "--resource",
        choices=["job-definitions", "job-runs"],
        default="job-definitions",
        help="Resource type",
    )
    parser.add_argument("--project-id", help="Filter by project_id (local filter)")
    parser.add_argument("--name-contains", help="Filter by name substring")
    args = parser.parse_args()

    ctx = scw_context()
    path = f"/serverless-jobs/v1alpha1/regions/{ctx['region']}/{args.resource}"
    data = request_json(path)
    key = args.resource.replace("-", "_")
    items = data.get(key, []) if isinstance(data, dict) else []
    filtered = filter_items(
        items,
        project_id=args.project_id or ctx.get("project_id"),
        name_contains=args.name_contains,
    )
    print_json({key: filtered})


if __name__ == "__main__":
    main()
