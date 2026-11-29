"""Download the eight dataset files into data/raw/ and verify them against Zenodo md5s."""

import hashlib
import shutil
from pathlib import Path

import requests
from huggingface_hub import hf_hub_download

ZENODO_API = "https://zenodo.org/api/records/17399948"
HF_REPO = "zixinding/CMS-trigger-l1"
RAW_DIR = Path("data/raw")
CHUNK = 1 << 20


def zenodo_files():
    """Return [(name, md5, url, size)] from the Zenodo record API."""
    r = requests.get(ZENODO_API, timeout=60)
    r.raise_for_status()
    out = []
    for f in r.json()["files"]:
        algo, digest = f["checksum"].split(":")
        assert algo == "md5", f"unexpected checksum type {algo} for {f['key']}"
        out.append((f["key"], digest, f["links"]["self"], f["size"]))
    return out


def md5sum(path):
    h = hashlib.md5()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(CHUNK), b""):
            h.update(chunk)
    return h.hexdigest()


def verify(path, md5):
    got = md5sum(path)
    if got != md5:
        raise RuntimeError(f"checksum mismatch for {path}: got {got}, expected {md5}")


def fetch_zenodo(url, dest):
    part = dest.with_suffix(dest.suffix + ".part")
    with requests.get(url, stream=True, timeout=60) as r:
        r.raise_for_status()
        with open(part, "wb") as fh:
            for chunk in r.iter_content(CHUNK):
                fh.write(chunk)
    part.rename(dest)


def fetch_hf(name, dest):
    cached = hf_hub_download(HF_REPO, name, repo_type="dataset")
    part = dest.with_suffix(dest.suffix + ".part")
    shutil.copyfile(cached, part)
    part.rename(dest)


def main():
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    for name, md5, url, size in zenodo_files():
        dest = RAW_DIR / name
        if dest.exists():
            print(f"{name}: exists, verifying")
        else:
            print(f"{name}: downloading {size / 1e6:.1f} MB from Zenodo")
            try:
                fetch_zenodo(url, dest)
            except requests.RequestException as e:
                print(f"{name}: Zenodo failed ({e}), falling back to Hugging Face")
                fetch_hf(name, dest)
        verify(dest, md5)
        print(f"{name}: md5 ok {md5}")


if __name__ == "__main__":
    main()
