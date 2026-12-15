"""Publishes the totals of the Votum opinion polls ("Deine Meinung").

Single votes (record type LawVote) are readable only by their creator. This script reads all of
them with a CloudKit server-to-server key whose developer account has the custom security role
"Aggregator", counts them per procedure and writes one LawTally record per procedure
(record name "tally-<lawID>": law, parliament, yes, no, abstain, total, updated). Everyone can
read LawTally; it contains no reference to any voter. Clients add their own newer change locally
until `updated` is later than that change.

Env: CLOUDKIT_KEY_ID, CLOUDKIT_PRIVATE_KEY (PEM), optional CLOUDKIT_ENV (default production).
Usage: python3 tally.py [--dry-run]
"""
import base64
import datetime as dt
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec

CONTAINER = "iCloud.com.h3p.VotumApp"
HOST = "https://api.apple-cloudkit.com"
CHOICES = {0: "yes", 1: "no", 2: "abstain"}


def env():
    return os.environ.get("CLOUDKIT_ENV", "production")


def call(path, body):
    """Signed CloudKit Web Services request against the public database."""
    key = serialization.load_pem_private_key(os.environ["CLOUDKIT_PRIVATE_KEY"].encode(), None)
    subpath = f"/database/1/{CONTAINER}/{env()}/public/{path}"
    data = json.dumps(body).encode()
    date = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    digest = base64.b64encode(hashlib.sha256(data).digest()).decode()
    signature = key.sign(f"{date}:{digest}:{subpath}".encode(), ec.ECDSA(hashes.SHA256()))
    request = urllib.request.Request(HOST + subpath, data=data, method="POST", headers={
        "Content-Type": "application/json",
        "X-Apple-CloudKit-Request-KeyID": os.environ["CLOUDKIT_KEY_ID"],
        "X-Apple-CloudKit-Request-ISO8601Date": date,
        "X-Apple-CloudKit-Request-SignatureV1": base64.b64encode(signature).decode(),
    })
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        sys.exit(f"CloudKit {path}: HTTP {error.code} {error.read().decode()[:500]}")


def query(record_type, keys):
    records, marker = [], None
    while True:
        body = {"query": {"recordType": record_type}, "resultsLimit": 200, "desiredKeys": keys}
        if marker:
            body["continuationMarker"] = marker
        page = call("records/query", body)
        for record in page.get("records", []):
            if "serverErrorCode" in record:
                sys.exit(f"CloudKit {record_type}: {record['serverErrorCode']} {record.get('reason', '')}")
            records.append(record)
        marker = page.get("continuationMarker")
        if not marker:
            return records


def value(record, key):
    return record.get("fields", {}).get(key, {}).get("value")


def count(votes):
    tallies = {}
    for vote in votes:
        law, choice = value(vote, "law"), value(vote, "choice")
        if not isinstance(law, str) or choice not in CHOICES:
            continue
        tally = tallies.setdefault(law, {"parliament": None, "yes": 0, "no": 0, "abstain": 0})
        tally[CHOICES[choice]] += 1
        if value(vote, "parliament") is not None:
            tally["parliament"] = value(vote, "parliament")
    return tallies


def main():
    dry = "--dry-run" in sys.argv
    started = int(dt.datetime.now(dt.timezone.utc).timestamp() * 1000)
    tallies = count(query("LawVote", ["law", "choice", "parliament"]))
    published = {value(r, "law"): r for r in query("LawTally", ["law", "parliament", "yes", "no", "abstain"])}
    operations = []
    for law in sorted(set(tallies) | set(published)):
        tally = tallies.get(law) or {"parliament": value(published[law], "parliament"), "yes": 0, "no": 0, "abstain": 0}
        old = published.get(law)
        if old and all(value(old, k) == tally[k] for k in ("yes", "no", "abstain")):
            continue
        fields = {
            "law": {"value": law, "type": "STRING"},
            "yes": {"value": tally["yes"], "type": "INT64"},
            "no": {"value": tally["no"], "type": "INT64"},
            "abstain": {"value": tally["abstain"], "type": "INT64"},
            "total": {"value": tally["yes"] + tally["no"] + tally["abstain"], "type": "INT64"},
            "updated": {"value": started, "type": "TIMESTAMP"},
        }
        if tally["parliament"] is not None:
            fields["parliament"] = {"value": tally["parliament"], "type": "INT64"}
        operations.append({"operationType": "forceReplace",
                           "record": {"recordType": "LawTally", "recordName": f"tally-{law}", "fields": fields}})
    print(f"{sum(t['yes'] + t['no'] + t['abstain'] for t in tallies.values())} Stimmen, "
          f"{len(tallies)} Vorhaben, {len(operations)} Summen geändert")
    if dry:
        return
    for i in range(0, len(operations), 200):
        result = call("records/modify", {"operations": operations[i:i + 200], "atomic": False})
        errors = [r for r in result.get("records", []) if "serverErrorCode" in r]
        if errors:
            sys.exit(f"LawTally: {errors[:3]}")


if __name__ == "__main__":
    main()
