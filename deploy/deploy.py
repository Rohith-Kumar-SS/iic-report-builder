"""Publish the IIC Report Builder to GitHub Pages.

    python deploy/deploy.py            test, build, push the source (main) and the built site (gh-pages)
    python deploy/deploy.py --no-test  skip the tests (the build still type-checks)

Live at https://rohith-kumar-ss.github.io/iic-report-builder/
Repository: https://github.com/Rohith-Kumar-SS/iic-report-builder
  main      the source
  gh-pages  the built site (dist/), which GitHub Pages serves

GitHub authentication is the machine's git credential helper; no token is stored or printed.
Commit the source changes you want first; the script stops if the working tree is not clean.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import stat
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "deploy" / ".site"
GITHUB_USER = "Rohith-Kumar-SS"
REPO = "iic-report-builder"
REMOTE = f"https://github.com/{GITHUB_USER}/{REPO}.git"
SITE_URL = f"https://{GITHUB_USER.lower()}.github.io/{REPO}/"
DESCRIPTION = "Write IIC 8.0 activity reports on the official template and download them as PDF or Word (IIC, Amrita Vishwa Vidyapeetham, Coimbatore)"
# Optional extra lines for the gh-pages commit message, e.g. a Co-Authored-By trailer.
TRAILER = os.environ.get("DEPLOY_COMMIT_TRAILER", "").strip()


def say(msg: str) -> None:
    print(f"[deploy] {msg}", flush=True)


def run(cmd: list[str], cwd: Path = ROOT, check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=cwd, check=check, text=True, capture_output=True, shell=(os.name == "nt" and cmd[0] == "npm"))


def git(*args: str, cwd: Path = ROOT, check: bool = True) -> subprocess.CompletedProcess:
    return run(["git", *args], cwd=cwd, check=check)


def _token() -> str:
    out = subprocess.run(["git", "credential", "fill"], input="protocol=https\nhost=github.com\n\n",
                         capture_output=True, text=True, check=True).stdout
    tok = dict(line.split("=", 1) for line in out.splitlines() if "=" in line).get("password", "")
    if not tok:
        sys.exit("[deploy] no GitHub credential in the git credential helper; sign in with git first")
    return tok


def api(method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
    req = urllib.request.Request(f"https://api.github.com{path}", method=method,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={"Authorization": f"Bearer {_token()}", "Accept": "application/vnd.github+json",
                                          "User-Agent": "pages-deploy", "X-GitHub-Api-Version": "2022-11-28"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, {}


def check(skip_tests: bool) -> None:
    if not skip_tests:
        r = run(["npm", "test"], check=False)
        if r.returncode != 0:
            sys.exit(f"[deploy] tests failed, nothing published:\n{r.stdout[-3000:]}{r.stderr[-2000:]}")
        say("tests passed")
    r = run(["npm", "run", "build"], check=False)
    if r.returncode != 0:
        sys.exit(f"[deploy] build failed, nothing published:\n{r.stdout[-3000:]}{r.stderr[-2000:]}")
    say("built dist/")


def ensure_repo() -> None:
    code, _ = api("GET", f"/repos/{GITHUB_USER}/{REPO}")
    if code == 404:
        code, body = api("POST", "/user/repos", {"name": REPO, "description": DESCRIPTION, "homepage": SITE_URL,
                                                 "private": False, "has_wiki": False, "has_projects": False})
        if code != 201:
            sys.exit(f"[deploy] could not create the repository: HTTP {code} {body.get('message', '')}")
        say(f"created github.com/{GITHUB_USER}/{REPO} (public)")
    elif code != 200:
        sys.exit(f"[deploy] GitHub answered HTTP {code} for the repository")


def push_source() -> str:
    if not (ROOT / ".git").exists():
        sys.exit("[deploy] D:\\IIC-Report-Builder is not a git repository yet")
    if git("status", "--porcelain").stdout.strip():
        sys.exit("[deploy] the working tree has uncommitted changes; commit them first")
    if git("remote", "get-url", "origin", check=False).returncode != 0:
        git("remote", "add", "origin", REMOTE)
    r = git("push", "-u", "origin", "main", check=False)
    if r.returncode != 0:
        sys.exit(f"[deploy] git push of main failed:\n{r.stderr}")
    say("pushed main")
    return git("rev-parse", "--short", "HEAD").stdout.strip()


def _rm(path: Path) -> None:
    def onerror(func, p, _exc):  # .git objects are read-only on Windows
        os.chmod(p, stat.S_IWRITE)
        func(p)
    if path.exists():
        shutil.rmtree(path, onerror=onerror)


def push_site(sha: str) -> None:
    _rm(SITE)
    shutil.copytree(ROOT / "dist", SITE)
    (SITE / ".nojekyll").write_text("", encoding="utf-8")
    git("init", "-q", "-b", "gh-pages", cwd=SITE)
    git("add", "-A", cwd=SITE)
    msg = f"Deploy main@{sha}" + (f"\n\n{TRAILER}" if TRAILER else "")
    git("commit", "-q", "-m", msg, cwd=SITE)
    r = git("push", "-f", REMOTE, "gh-pages", cwd=SITE, check=False)
    if r.returncode != 0:
        sys.exit(f"[deploy] git push of gh-pages failed:\n{r.stderr}")
    say("pushed the built site to gh-pages")


def ensure_pages() -> None:
    want = {"source": {"branch": "gh-pages", "path": "/"}}
    code, body = api("GET", f"/repos/{GITHUB_USER}/{REPO}/pages")
    if code == 404:
        code, body = api("POST", f"/repos/{GITHUB_USER}/{REPO}/pages", want)
        if code not in (201, 409):
            sys.exit(f"[deploy] could not switch GitHub Pages on: HTTP {code} {body.get('message', '')}")
        say("GitHub Pages switched on (gh-pages, /)")
    elif body.get("source") != want["source"]:
        api("PUT", f"/repos/{GITHUB_USER}/{REPO}/pages", want)
        say("GitHub Pages pointed at gh-pages, /")


def main() -> None:
    ap = argparse.ArgumentParser(description="Publish the IIC Report Builder to GitHub Pages")
    ap.add_argument("--no-test", action="store_true", help="skip npm test")
    args = ap.parse_args()
    check(args.no_test)
    ensure_repo()
    sha = push_source()
    push_site(sha)
    ensure_pages()
    say(f"live (after a minute or so): {SITE_URL}")


if __name__ == "__main__":
    main()
