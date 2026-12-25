import json
import subprocess
from collections import defaultdict
from pathlib import Path


def git(*args):
    return subprocess.check_output(["git", *args])


def key(spec, name, code):
    return json.dumps([str(v).strip().upper() for v in (spec,name,code)], ensure_ascii=False, separators=(",", ":"))


def build():
    # Compare successive production-branch trees, so a merge is one data release.
    if git("rev-parse", "--is-shallow-repository").strip() == b"true":
        git("fetch", "--unshallow", "origin")
    git("merge-base", "--is-ancestor", BASE, "HEAD")
    changes = {}
    previous = snapshot(BASE)
    for rev in git("rev-list", "--first-parent", "--reverse", BASE+"..HEAD", "--", *PATHS).decode().splitlines():
        current = snapshot(rev)
        stamp = int(git("show", "-s", "--format=%ct", rev)) * 1000
        for identity in previous.keys() | current.keys():
            if previous.get(identity) != current.get(identity):
                changes[identity] = stamp
        previous = current
    OUTPUT.write_text(json.dumps(changes, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

from io import BytesIO
import re
from openpyxl import load_workbook

BASE = "ab4cc5ad85f06766bea74390e2d3669ebb091d30"
PATHS = ["public/*.xlsx"]
OUTPUT = Path("public/git-code-changes.json")
PATTERN = re.compile(r"public/A-SPEC CODELISTS Version (\d+)\.(\d+)\.(\d+) MASTER WIP - (\d{8})\.xlsx$", re.I)


def snapshot(rev):
    files = git("ls-tree", "-r", "--name-only", rev, "public").decode().splitlines()
    choices = [(m[4], tuple(map(int,m.groups()[:3])), m[0]) for f in files if (m := PATTERN.fullmatch(f))]
    filename = max(choices)[2]
    book = load_workbook(BytesIO(git("show", rev+":"+filename)), read_only=True, data_only=True)
    sheet = next((s for s in book if "MASTER" in s.title.upper()), book.worksheets[0])
    rows = iter(sheet.values)
    headers = [str(v).strip().upper() for v in next(rows)]
    def column(*names):
        return next(i for i,h in enumerate(headers) if h in names)
    columns = [column("SPEC"),column("CODELIST_NAME"),column("CODE_VALUE","CODE")]
    public = [i for i,h in enumerate(headers) if h in {
        "SPEC", "CODELIST_NAME", "CODE_VALUE", "DESCRIPTION", "COMMENT", "SPEC_COVERAGE",
        "CURRENT VERSIONS\n2019 & 2023", "ADDED - A, MODIFIED - M, REMOVED - R", "DATE_MODIFIED"
    }]
    groups = defaultdict(list)
    for row in rows:
        parts = [row[i] for i in columns]
        if all(parts) and str(parts[0]).strip().upper() in {"B","D","O","R","S","W"}:
            groups[key(*parts)].append(tuple(str(row[i] if row[i] is not None else "") for i in public))
    book.close()
    return {k: sorted(v) for k,v in groups.items()}


if __name__ == "__main__":
    build()
    OUTPUT.with_name("release-source.json").write_text(json.dumps({
        "repository": "GissaZeyu/aspec-codelist-dashboard",
        "commit": git("rev-parse", "HEAD").decode().strip()
    }), encoding="utf-8")
