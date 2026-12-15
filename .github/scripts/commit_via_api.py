"""Commits the staged changes to main through the GitHub API, so GitHub signs the commit (verified),
which branch rules requiring signed commits accept. Retries when main moved during the run."""
import base64, json, os, subprocess, sys, time, urllib.error, urllib.request

REPO, TOKEN, BRANCH = os.environ["GITHUB_REPOSITORY"], os.environ["GH_TOKEN"], "main"


def api(method, path, body=None):
    req = urllib.request.Request(f"https://api.github.com/repos/{REPO}/{path}", method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {TOKEN}", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read() or b"null")


def staged():
    out = subprocess.run(["git", "diff", "--cached", "--name-status", "--no-renames"], capture_output=True, text=True, check=True).stdout
    return [line.split("\t", 1) for line in out.splitlines() if line]


def main(message):
    changes = staged()
    if not changes:
        print("Keine Änderungen.")
        return
    entries = []
    for status, path in changes:
        if status == "D":
            entries.append({"path": path, "mode": "100644", "type": "blob", "sha": None})
        else:
            with open(path, "rb") as f:
                blob = api("POST", "git/blobs", {"content": base64.b64encode(f.read()).decode(), "encoding": "base64"})
            entries.append({"path": path, "mode": "100644", "type": "blob", "sha": blob["sha"]})
    for attempt in range(4):
        head = api("GET", f"git/ref/heads/{BRANCH}")["object"]["sha"]
        base_tree = api("GET", f"git/commits/{head}")["tree"]["sha"]
        tree = api("POST", "git/trees", {"base_tree": base_tree, "tree": entries})
        commit = api("POST", "git/commits", {"message": message, "tree": tree["sha"], "parents": [head]})
        try:
            api("PATCH", f"git/refs/heads/{BRANCH}", {"sha": commit["sha"], "force": False})
            print("Commit", commit["sha"], "verified:", commit.get("verification", {}).get("verified"))
            return
        except urllib.error.HTTPError as error:
            print("main ist weitergezogen, neuer Versuch:", error.code)
            time.sleep(3 + attempt * 3)
    sys.exit("Push fehlgeschlagen")


if __name__ == "__main__":
    main(sys.argv[1])
