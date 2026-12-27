"""One command for everything: generate, train, evaluate, browser parity, simulation.
    npm.cmd run train:a1
Every step is its own process with a time and memory limit and at most two threads."""
import json
import os
import subprocess
import sys
import time

import psutil

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.setdefault("TARAZU_A1_OUT", r"E:\Tarazu-private\t1-a1\training")
LIMIT_MB, STEP_SECONDS, TOTAL_SECONDS = 3000, 900, 5400
env = dict(os.environ, OMP_NUM_THREADS="2", OPENBLAS_NUM_THREADS="2", MKL_NUM_THREADS="2", LOKY_MAX_CPU_COUNT="2", PYTHONDONTWRITEBYTECODE="1", PYTHONIOENCODING="utf-8")


def step(name, cmd, used):
    p = psutil.Popen(cmd, cwd=HERE, env=env)
    p.nice(psutil.BELOW_NORMAL_PRIORITY_CLASS if os.name == "nt" else 10)
    p.cpu_affinity([0, 1])
    t, peak = time.time(), 0
    while p.poll() is None:
        try:
            mb = sum(q.memory_info().rss for q in [p, *p.children(recursive=True)]) / 1e6
        except psutil.Error:
            mb = 0
        peak = max(peak, mb)
        free = psutil.virtual_memory().available / 1e6
        if mb > LIMIT_MB or free < 1500 or time.time() - t > STEP_SECONDS or time.time() - used > TOTAL_SECONDS:
            for q in [*p.children(recursive=True), p]:
                q.kill()
            sys.exit(f"{name} stopped: {mb:.0f} MB used, {free:.0f} MB free, {time.time() - t:.0f} s")
        time.sleep(.25)
    if p.returncode:
        sys.exit(f"{name} failed with code {p.returncode}")
    return dict(step=name, seconds=round(time.time() - t, 1), peak_mb=round(peak))


def main():
    if psutil.virtual_memory().available < 3e9 or psutil.disk_usage(os.path.splitdrive(OUT)[0] + os.sep).free < 1e9:
        sys.exit("Not started: under 3 GB of memory or 1 GB of disk free.")
    os.makedirs(OUT, exist_ok=True)
    start, log = time.time(), []
    for name, cmd in [("generate", [sys.executable, "generate.py"]), ("train", [sys.executable, "train.py"]), ("evaluate", [sys.executable, "evaluate.py"]),
                      ("parity", ["node", "parity.mjs", OUT]), ("simulate", ["node", "simulate.mjs", OUT])]:
        print("==", name, flush=True)
        log.append(step(name, cmd, start))
    json.dump(dict(steps=log, total_seconds=round(time.time() - start, 1), threads=2, memory_limit_mb=LIMIT_MB), open(os.path.join(OUT, "resources.json"), "w"), indent=1)
    r = json.load(open(os.path.join(OUT, "final-test.json"), encoding="utf-8"))
    print("\nError on the final period (WAPE, lower is better)")
    names = ["last", "ma7", "ma14", "ma28", "ma56", "weekday", "ses", "tsb", "tree", "boost", "used"]
    print("days " + " ".join(f"{n:>8}" for n in names) + "  windows")
    for h, c in r["result"]["all"].items():
        print(f"{h:>4} " + " ".join(f"{100 * c[n]['wape']:7.1f}%" for n in names) + f"  {c['used']['n']}")
    print("Trained model accepted:", r["accepted"], "\nPractice data only. Accuracy in a real shop is unknown."); print(log)


main()
