"""Run one external plugin and restart it after local source changes."""
from __future__ import annotations

import argparse
import os
import signal
import subprocess
import sys
from pathlib import Path
from threading import Event


def _snapshot(root: Path):
    result = {}
    for folder, dirs, files in os.walk(root):
        dirs[:] = [name for name in dirs if not name.startswith(".")
                   and name not in ("__pycache__", "node_modules", "venv", "data", "logs")]
        for name in files:
            path = Path(folder) / name
            if name.startswith(".") or path.suffix != ".py" or path.is_symlink():
                continue
            try:
                stat = path.stat()
            except FileNotFoundError:
                continue
            result[path] = (stat.st_mtime_ns, stat.st_size)
    return result


def _stop(child):
    if child is None or child.poll() is not None:
        return
    child.terminate()
    try:
        child.wait(timeout=2)
    except subprocess.TimeoutExpired:
        child.kill()
        child.wait()


def watch_plugin(entry, args=(), *, stopped: Event, interval=0.3):
    if os.getenv("MENGKA_PLUGIN_CONNECTION_FILE"):
        raise RuntimeError("Watch mode cannot run inside managed IPC")
    file = Path(entry).resolve(strict=True)
    if not file.is_file() or file.suffix != ".py":
        raise ValueError("Expected a Python plugin entry file")
    child = previous = None
    try:
        while not stopped.is_set():
            current = _snapshot(file.parent)
            if current != previous and file.is_file():
                _stop(child)
                if stopped.is_set():
                    break
                previous = current
                child = subprocess.Popen([sys.executable, "-B", str(file), *args], cwd=file.parent)
            stopped.wait(interval)
    finally:
        _stop(child)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("entry")
    parser.add_argument("args", nargs=argparse.REMAINDER)
    options = parser.parse_args()
    stop = Event()
    for name in (signal.SIGINT, signal.SIGTERM):
        signal.signal(name, lambda *_: stop.set())
    watch_plugin(options.entry, options.args, stopped=stop)
