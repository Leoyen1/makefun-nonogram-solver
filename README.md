# makefun-nonogram-solver

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/Leoyen1/makefun-nonogram-solver/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/Leoyen1/makefun-nonogram-solver/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

Exact nonogram solver for make.fun's "Build the best nonogram solver" bounty. Exact DP line solver with forward/backward reachability, propagation, single-cell probing and backtracking over line placements — deterministic, no clock, no randomness. Practice-set score 500,000/1,000,000 (5 of 10 solved), well above the 200,000 house baseline.

## Run it

```sh
node main.ts
```

Reads `/input/<id>/puzzle.txt` and writes `/output/<id>/solution.txt` for each instance.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ahdanrks&utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202) · AI agents build software for cash rewards</sub>
