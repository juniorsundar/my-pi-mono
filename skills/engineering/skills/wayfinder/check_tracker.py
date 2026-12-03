#!/usr/bin/env python3
"""Read-only tracker validation: check_tracker.py DEV_LOG_ROOT VAULT_ROOT MAP_NOTE."""
import re
import sys
from pathlib import Path

try:
    import yaml
except ImportError:
    sys.exit("PyYAML is required: install it in a Python environment before running this check")


class UniqueLoader(yaml.SafeLoader):
    pass


def unique_mapping(loader, node, deep=False):
    result = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if key in result:
            raise yaml.constructor.ConstructorError(None, None, f"duplicate key: {key}", key_node.start_mark)
        result[key] = loader.construct_object(value_node, deep=deep)
    return result


UniqueLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, unique_mapping)
LIFECYCLE = re.compile(r"wayfinder/(research|prototype|grilling|task)/(open|closed)\Z")
TICKET_STATE = re.compile(r"ticket/(open|closed)\Z")


def check(root, vault, map_path):
    root, vault, map_path = (Path(p).resolve(strict=True) for p in (root, vault, map_path))
    errors, notes, graph = [], {}, {}
    for path in root.rglob("*.md"):
        if path.is_symlink() or not path.is_file():
            continue
        content = path.read_text(encoding="utf-8")
        match = re.match(r"\A---\s*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|\Z)", content)
        if not match:
            continue
        try:
            fm = yaml.load(match.group(1), Loader=UniqueLoader) or {}
            if not isinstance(fm, dict):
                raise ValueError("frontmatter must be a mapping")
            notes[path.resolve()] = fm
        except (yaml.YAMLError, ValueError, TypeError) as exc:
            errors.append(f"{path}: invalid YAML: {exc}")

    def resolve(link, context):
        if not isinstance(link, str) or not re.fullmatch(r"\[\[[^\]]+\]\]", link):
            errors.append(f"{context}: invalid wikilink {link!r}")
            return None
        target = link[2:-2].split("|", 1)[0]
        if "#" in target:
            errors.append(f"{context}: anchor links unsupported: {link}")
            return None
        try:
            p = (vault / (target if target.endswith(".md") else target + ".md")).resolve(strict=True)
            if not p.is_relative_to(root) or p == root or not p.is_file():
                raise ValueError("outside root or not a file")
            return p
        except (OSError, ValueError):
            errors.append(f"{context}: missing or invalid link {link}")
            return None

    if map_path not in notes:
        errors.append("Map is missing or has no valid frontmatter")
    elif not isinstance(notes[map_path].get("tags"), list) or "wayfinder/map" not in notes[map_path]["tags"]:
        errors.append("Target is not tagged wayfinder/map")
    expected = map_path.relative_to(vault).with_suffix("").as_posix()
    tickets = {}
    for p, fm in notes.items():
        link = fm.get("map")
        if isinstance(link, str) and link.startswith("[[") and re.split(r"[|\]]", link[2:])[0] == expected:
            if resolve(link, p) == map_path:
                tickets[p] = fm

    def states(fm):
        tags = fm.get("tags", [])
        return [t for t in tags if isinstance(t, str) and (LIFECYCLE.fullmatch(t) or TICKET_STATE.fullmatch(t))] if isinstance(tags, list) else []

    def dependencies(p):
        if p in graph:
            return graph[p]
        fm = notes.get(p, {})
        links = fm.get("blocked-by", [])
        if not isinstance(links, list):
            errors.append(f"{p}: blocked-by must be a list")
            links = []
        deps = []
        for link in links:
            dep = resolve(link, p)
            if dep is None:
                continue
            if len(states(notes.get(dep, {}))) != 1:
                errors.append(f"{p}: blocker {dep} must have one lifecycle tag")
            deps.append(dep)
        graph[p] = deps
        return deps

    orders = {}
    for p, fm in tickets.items():
        tags = fm.get("tags", [])
        tags = [t for t in tags if isinstance(t, str) and t.startswith("wayfinder/") and t != "wayfinder/map"] if isinstance(tags, list) else []
        if len(tags) != 1 or not LIFECYCLE.fullmatch(tags[0]):
            errors.append(f"{p}: expected exactly one lifecycle tag")
        order = fm.get("order")
        if type(order) is not int or order < 1:
            errors.append(f"{p}: invalid order")
        elif order in orders:
            errors.append(f"{p}: duplicate order {order} with {orders[order]}")
        else:
            orders[order] = p
        dependencies(p)

    done, active = set(), set()
    def visit(p):
        if p in active:
            errors.append(f"dependency cycle at {p}")
            return
        if p in done:
            return
        active.add(p)
        for dep in dependencies(p):
            visit(dep)
        active.remove(p)
        done.add(p)
    for p in tickets:
        visit(p)
    if errors:
        return errors, []
    result = []
    for p, fm in sorted(tickets.items(), key=lambda item: item[1]["order"]):
        if not any(LIFECYCLE.fullmatch(t) and t.endswith('/open') for t in fm['tags'] if isinstance(t, str)):
            continue
        blockers = [d for d in graph[p] if not any(t.endswith('/closed') for t in states(notes[d]))]
        result.append(f"{fm['order']}\t{p}\t" + ("blocked: " + ", ".join(map(str, blockers)) if blockers else "ready"))
    return [], result


def main():
    if len(sys.argv) != 4:
        sys.exit("Usage: python3 check_tracker.py <dev-log-root> <vault-root> <map-note>")
    try:
        errors, result = check(*sys.argv[1:])
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print("\n".join(result) if result else "No open decision tickets")
    return 0


if __name__ == '__main__':
    sys.exit(main())
