"""Checks a grammar map: python3 check.py cs [de ...]. Without arguments: every map here."""
import pathlib, re, sys

HERE = pathlib.Path(__file__).parent
STEPS = {"A1": 4, "A2": 5, "B1": 6, "B2": 6, "C1": 6}
SLOTS = [f"{l}.{s}.{a}/{n}" for l, c in STEPS.items() for s in range(1, 5) for a in range(1, c + 1) for n in (2, 4, 6)]
ID = re.compile(r"[a-z]{2}\.[a-z]+\.[a-z0-9-]+")


def rows(text, head):
    part = text.split(f"\n## {head}\n", 1)
    if len(part) < 2:
        return []
    lines = [l for l in part[1].split("\n## ")[0].splitlines() if l.startswith("|")]
    return [[c.strip().strip("`") for c in l.strip().strip("|").split("|")] for l in lines[2:]]


def ids(cell):
    return ID.findall(cell)


def check(lang):
    text, bad = (HERE / f"{lang}.md").read_text(), []
    topics, seen = {}, {}
    for r in rows(text, "Темы"):
        if len(r) != 8 or "" in r:
            bad.append(f"topic row: {r[:2]}"); continue
        if r[0] in topics: bad.append(f"topic twice: {r[0]}")
        if not ID.fullmatch(r[0]) or not r[0].startswith(lang + "."): bad.append(f"id: {r[0]}")
        if r[2] not in STEPS or r[3] not in "123": bad.append(f"level or size: {r[0]}")
        if r[7] not in ("сверено", "проверить"): bad.append(f"status: {r[0]}")
        topics[r[0]] = r
    lessons = rows(text, "Уроки")
    if [r[0] for r in lessons] != SLOTS: bad.append(f"slots: {len(lessons)} of 324 or out of order: {sorted(set(SLOTS) - {r[0] for r in lessons})[:5]}")
    previous = None
    for r in lessons:
        if len(r) != 3 or "" in r: bad.append(f"lesson row: {r}"); continue
        slot, what, used = r[0], r[1], ids(r[1])
        for u in used:
            if u not in topics: bad.append(f"{slot}: no topic {u}")
        if what == previous: bad.append(f"{slot}: same as before")
        previous = what
        if what.startswith(("mix:", "again:")):
            if what.startswith("mix:") and not 2 <= len(used) <= 4: bad.append(f"{slot}: mix of {len(used)}")
            if what.startswith("again:") and len(used) != 1: bad.append(f"{slot}: again of {len(used)}")
            bad += [f"{slot}: {u} not taught yet" for u in used if u not in seen]
            continue
        m = re.fullmatch(r"(\S+)`?#([123])", what)
        if not m or m[1] not in topics: bad.append(f"{slot}: {what}"); continue
        t, n = m[1], int(m[2])
        if seen.get(t, 0) != n - 1: bad.append(f"{slot}: {t}#{n} out of order")
        if n == 1:
            bad += [f"{slot}: {t} needs {p} first" for p in ids(topics[t][4]) if p not in seen]
            if topics[t][2] != slot[:2]: bad.append(f"{slot}: {t} is of level {topics[t][2]}")
        seen[t] = n
    for t, r in topics.items():
        if str(seen.get(t, 0)) != r[3]: bad.append(f"{t}: {seen.get(t, 0)} of {r[3]} lessons placed")
        bad += [f"{t}: unknown {u}" for u in ids(r[4]) + ids(r[5]) if u not in topics]
    if not 115 <= len(topics) <= 150: bad.append(f"{len(topics)} topics")
    sure = sum(r[7] == "сверено" for r in topics.values())
    print(f"{lang}: {len(topics)} тем, сверено {sure}, уроков {len(lessons)}:", "всё сошлось" if not bad else f"{len(bad)} замечаний")
    for b in bad[:40]: print("  ", b)
    return not bad


langs = sys.argv[1:] or sorted(p.stem for p in HERE.glob("??.md"))
sys.exit(0 if all([check(l) for l in langs]) else 1)
