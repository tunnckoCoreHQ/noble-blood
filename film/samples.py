"""Downloads the CC0 samples of the track, 300 MB: python film/samples.py <folder>. It needs `gh`."""
import io
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

ROOT = sys.argv[1]
REPOS = [
    ("sfzinstruments/karoryfer.swagbass", "master", r"notes/(a1|c2|eb2|gb2|a2|c3|eb3|gb3|a3)_fff_rr[123]\.wav", "bass"),
    ("sgossner/VSCO-2-CE", "master", r"Brass/Trumpet/stac/.*v3|Brass/Tenor Trombone/stac/.*v4|Brass/Trumpet/sus/|Brass/Tenor Trombone/sus/", "brass"),
    ("sgossner/VSCO-2-CE", "master", r"Percussion/(cymbal-crash1_ff|Cowbell1|Conga|Quinto|Tamb1|BDrumNew|Triangle3)", "perc"),
    ("freepats/electric-guitar-FSBS-clean", "main", r"samples/bridge/.*_0[12]\.flac$", "guitar"),
]
KIT = "https://audizer.com/sample-packs/gogodze-seventies-wav.zip"


def get(url):
    return urllib.request.urlopen(url, timeout=60).read()


def save(job):
    url, path = job
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url)
    with open(path, "wb") as f:
        f.write(data)


jobs = []
for repo, branch, pattern, folder in REPOS:
    tree = json.loads(subprocess.check_output(["gh", "api", f"repos/{repo}/git/trees/{branch}?recursive=1"]))["tree"]
    for entry in tree:
        if entry["type"] == "blob" and re.search(pattern, entry["path"]):
            url = f"https://raw.githubusercontent.com/{repo}/{branch}/{urllib.parse.quote(entry['path'])}"
            jobs.append((url, os.path.join(ROOT, folder, os.path.basename(entry["path"]))))
with ThreadPoolExecutor(8) as pool:
    list(pool.map(save, jobs))
zipfile.ZipFile(io.BytesIO(get(KIT))).extractall(os.path.join(ROOT, "gogodze"))
print(len(jobs), "notes and one kit")
