"""Offline kit acceptance. Run from an extracted trusted kit using Python 3.10+."""
from contextlib import contextmanager
from pathlib import Path
import os
import json
import http.client
import shutil
import subprocess
import sys
import tempfile
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
WIN = os.name == "nt"


def run(args, cwd, repeat=False):
    result = subprocess.run(args, cwd=cwd, stdin=subprocess.DEVNULL,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=180)
    if repeat:
        if result.returncode == 0 or b"Existing .venv will not be overwritten" not in result.stdout:
            raise RuntimeError("Second installation did not reject the existing environment")
    else:
        if result.returncode:
            sys.stderr.buffer.write(result.stdout)
            raise RuntimeError("Offline step failed")


@contextmanager
def windows_lock(path):
    command = """
    $ErrorActionPreference = 'Stop'
    $f = [IO.FileStream]::new($env:LUCE_FIXTURE,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
    try { [Console]::WriteLine('locked'); [Console]::ReadLine() | Out-Null }
    finally { $f.Dispose() }
    """
    with subprocess.Popen(["powershell.exe","-NoProfile","-NonInteractive","-Command",command],
                          env=dict(os.environ,LUCE_FIXTURE=str(path)), stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE) as proc:
        try:
            if proc.stdout.readline().strip()!=b"locked":
                raise RuntimeError("FileStream lock unavailable")
            yield
        finally:
            proc.communicate(b"release\n",timeout=10)
            if proc.returncode:
                raise RuntimeError("FileStream helper failed")


def check_lock():
    sys.path.insert(0,str(ROOT/"dot"))
    import test_recovery as t
    case=t.RecoveryTests()
    try:
        case.setup_account()
        before=case.seed()
        target=case.root/"rules.json"
        with windows_lock(target):
            with case.assertRaises(PermissionError) as caught:
                t.change(case.app,case.key,"save",before["revision"])
            case.assertEqual(Path(caught.exception.filename2),target)
            case.assertTrue((case.root/t.JOURNAL).is_file())
            case.assertEqual(t.json.loads(target.read_bytes()),t.EXAMPLE)
        case.assertEqual(case.read(),before)
        case.assertEqual(case.read(),before)
        case.check(before,t.EXAMPLE)
        saved=t.change(case.app,case.key,"save",before["revision"])
        case.check(saved,t.PLUGIN)
        with case.assertRaises(t.Conflict):
            t.change(case.app,case.key,"restore",before["revision"])
    finally:
        case.doCleanups()


def panel(python, root):
    with subprocess.Popen([python,"-B","dot/gateway.py","panel","--sample"],cwd=root,
                          stdout=subprocess.PIPE,env=dict(os.environ,PYTHONUTF8="1")) as proc:
        try:
            proc.stdout.readline()
            url=proc.stdout.readline().decode().strip().split("#")[0]
            if not url.startswith("http://127.0.0.1:") or not url.split(":")[-1].rstrip("/").isdigit():
                raise RuntimeError("Unexpected panel address")
            opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with opener.open(url,timeout=5) as response:
                if b"Luce Link" not in response.read():
                    raise RuntimeError("Sample panel not found")
        finally:
            proc.terminate()
            proc.wait(timeout=10)


def wizard(python,root):
    env=dict(os.environ,PYTHONUTF8="1",HOME=str(root),USERPROFILE=str(root))
    with subprocess.Popen([python,"-B","dot/gateway.py","setup","--sample"],cwd=root,
                          env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE) as proc:
        try:
            proc.stdout.readline()
            base,secret=proc.stdout.readline().decode().strip().split("/#")
            if not base.startswith("http://127.0.0.1:"):
                raise RuntimeError("Unexpected wizard address")
            def post(route,body):
                conn=http.client.HTTPConnection("127.0.0.1",int(base.rsplit(":",1)[1]),timeout=5)
                try:
                    conn.request("POST","/"+route,json.dumps(body),{"Content-Type":"application/json",
                                 "Authorization":"Bearer "+secret,"Origin":base})
                    return json.loads(conn.getresponse().read())
                finally:
                    conn.close()
            if not post("options",{})["sampleOnly"]:
                raise RuntimeError("Local mode enabled in sample")
            demo=dict(kind="sample",protocol="ws",port=3001,path="/",bot="100",owner="201",
                      groups=[],origin="https://demo.invalid")
            demo["receipt"]=post("review",demo)["receipt"]
            if post("finish",demo)["result"]!="simulated" or proc.wait(timeout=10):
                raise RuntimeError("Wizard failed")
            if (root/".luce-link").exists():
                raise RuntimeError("Unexpected account directory")
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=10)


def main():
    if not (ROOT/"wheels").is_dir():
        sys.exit("Run from the offline kit")
    with tempfile.TemporaryDirectory(prefix="Luce 离线 测试 ") as folder:
        root=Path(folder)
        for name in ("install.py","install.cmd","diagnose.cmd","requirements.txt","VERSION"):
            shutil.copyfile(ROOT/name,root/name)
        for name in ("dot","wheels"):
            (root/name).mkdir()
            for file in (ROOT/name).iterdir():
                if file.is_file() and not file.is_symlink() and (file.suffix in
                        {".py",".whl",".html",".css",".js"} or file.name=="sample.link.json"):
                    shutil.copyfile(file,root/name/file.name)
        python=root/(".venv/Scripts/python.exe" if WIN else ".venv/bin/python")
        install=["cmd.exe","/d","/c","install.cmd"] if WIN else [sys.executable,"-I","-B","install.py"]
        wheel=root/"wheels"/"websockets-16.0-py3-none-any.whl"
        original=wheel.read_bytes()
        wheel.unlink()
        for expected in (b"Offline wheel missing", b"Wheel checksum mismatch"):
            bad=subprocess.run(install,cwd=root,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                               stderr=subprocess.STDOUT,timeout=60)
            if not bad.returncode or expected not in bad.stdout or (root/".venv").exists():
                raise RuntimeError("Offline preflight did not protect the installation")
            wheel.write_bytes(b"synthetic damaged package")
        wheel.write_bytes(original)
        print("PASS missing and corrupted wheel rejected before environment creation")
        run(install,root)
        marker=python.parent/"kit-marker"
        marker.write_bytes(b"original")
        run(install,root,repeat=True)
        if marker.read_bytes()!=b"original":
            raise RuntimeError("Existing installation changed")
        if WIN:
            run(["cmd.exe","/d","/c","diagnose.cmd"],root)
            run([python,"-B",__file__,"--lock"],root)
        else:
            run([python,"-B","dot/link_sdk.py","dot/sample.link.json"],root)
        panel(python,root)
        wizard(python,root)
        print("PASS setup --sample, clean exit without account data")
        print("PASS installation, repeat protection, loopback sample")
        print("PASS Windows CMD and FileStream" if WIN else "Windows CMD and FileStream not tested")


if __name__=="__main__":
    if WIN and sys.argv[1:]==["--lock"]:
        check_lock()
    else:
        main()
