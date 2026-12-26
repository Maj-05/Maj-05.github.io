"""Install into a fresh private environment. Never start a bridge."""
import hashlib
from pathlib import Path
import os
import subprocess
import sys

root = Path(__file__).resolve().parent
env = root / ".venv"


def fail(message):
    sys.exit("Installation stopped. " + message)


if sys.version_info < (3, 10):
    fail("Requires Python 3.10+ with venv and ensurepip.")
if env.is_symlink() or env.exists():
    fail("Use a fresh extraction folder. Existing .venv will not be overwritten.")
try:
    import ensurepip
    import venv
    import sqlite3
except ImportError:
    fail("Install Python with venv, ensurepip and SQLite support.")
wheel = root / "wheels" / "websockets-16.0-py3-none-any.whl"
if not wheel.is_file():
    fail("Offline wheel missing. Extract the complete offline kit or follow README.md for source installation.")
try:
    expected = (root/"requirements.txt").read_text(encoding="ascii").strip()
    if expected != "websockets==16.0 --hash=sha256:" + hashlib.sha256(wheel.read_bytes()).hexdigest():
        fail("Wheel checksum mismatch. Verify the ZIP checksum and extract a fresh copy.")
except (OSError, UnicodeError):
    fail("Cannot read the package. Check permissions and extract the full ZIP.")

stage = "create the virtual environment"
try:
    print("[1/3] Creating a local Python environment", flush=True)
    env.mkdir(mode=0o700)
    venv.create(env, with_pip=True)
    python = env / ("Scripts/python.exe" if os.name=="nt" else "bin/python")
    stage = "install the pinned offline dependency"
    print("[2/3] Installing the verified local wheel", flush=True)
    subprocess.run([str(python), "-I", "-m", "pip", "--isolated", "--disable-pip-version-check",
                    "install", "--no-index", "--no-deps", "--require-hashes", "--find-links", str(root/"wheels"),
                    "-r", str(root/"requirements.txt")], check=True)
    stage = "complete the offline checks"
    print("[3/3] Testing with synthetic accounts and loopback only", flush=True)
    subprocess.run([str(python), "-B", str(root/"dot"/"gateway.py"), "demo"],check=True)
except (OSError, subprocess.SubprocessError):
    fail("Could not " + stage + ". Check disk space, permissions and Python components. Retry in a fresh folder.")
print("Installed. No live gateway started.")
print("Try setup.cmd or sample.cmd" if os.name=="nt" else "Try .venv/bin/python -B dot/gateway.py setup --sample")
