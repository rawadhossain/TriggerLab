"""Longest dependency path of 'add' operations in the HLS dense-module schedules (Phase 7, D32 evidence).

Reads the committed Vitis HLS verbose schedule reports results/robustness_study/sched/<run>/dense_latency_*.verbose.sched.rpt
and prints, per run and dense module, the number of add operations, the longest chain of dependent adds (through
any intermediate operation, e.g. the saturation selects) and the number of FSM states.
Run: python -m l1trig.robust.add_depth results/robustness_study/sched
"""

import argparse
import re
import sys
from pathlib import Path

OP = re.compile(r'^ST_(\d+) : Operation \d+ .*?"%(\S+) = (\w+) (.*?)"\s+\[')


def read_ops(path):
    """name -> (state, opcode, operand names) for every scheduled operation."""
    ops = {}
    for line in open(path):
        m = OP.match(line)
        if m:
            st, name, op, args = m.groups()
            ops[name] = (int(st), op, re.findall(r"%([\w.]+)", args))
    return ops


def add_depth(ops):
    """Largest number of add operations on any dependency path."""
    memo = {}

    def depth(n):
        if n not in ops:
            return 0
        if n not in memo:
            _, op, args = ops[n]
            memo[n] = (op == "add") + max([depth(a) for a in args], default=0)
        return memo[n]

    return max(depth(n) for n, (_, op, _) in ops.items() if op == "add")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("sched_dir")
    args = ap.parse_args()
    sys.setrecursionlimit(10000)
    for f in sorted(Path(args.sched_dir).glob("*/dense_latency*.verbose.sched.rpt")):
        ops = read_ops(f)
        module = "enc (config2)" if "config2" in f.name else "dec (config4)"
        n_add = sum(op == "add" for _, op, _ in ops.values())
        print(f"{f.parent.name} {module}: adds {n_add}, max add-chain depth {add_depth(ops)}, "
              f"FSM states {max(s for s, _, _ in ops.values())}")


if __name__ == "__main__":
    main()
