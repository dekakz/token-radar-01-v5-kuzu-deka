# token-radar-01-v5-kuzu-deka

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dekakz/token-radar-01-v5-kuzu-deka/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dekakz/token-radar-01-v5-kuzu-deka/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar (radar-6): a comps-fitted value model over a sealed DefiLlama snapshot, ranking 200 pre-token protocols by implied value with launch odds, expected value, net value per hour, bootstrap rank ranges, and a costed farm plan for every row. Every one of the 758 protocols in the snapshot is accounted for in named lanes — 289 rankable by category, 416 traded set aside at market cap, 53 excluded with reasons — and every model term is tested held-out twice with a noise control. The dashboard is a warm-paper, sortable/filterable page with a detail view, comps scatter, an integrity strip, a census of all 758 protocols, and the methodology shown on the page.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=rsn6dept&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
