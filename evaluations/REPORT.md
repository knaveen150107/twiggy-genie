# Twiggy Genie Evaluation Report

Evaluated **40** end-to-end intents from `dataset/twiggy_genie_v1/intents.json` through the Genie Agent, Remote MCP tool layer, and backend guardrails.

## Summary Metrics

| Metric | Result |
| --- | --- |
| Total intents | 40 |
| Task success rate | **100.0%** (40/40) |
| Constraint violations | **0** |
| Average MCP tool calls | 4.15 |
| Average latency | 9.13 ms |
| p95 latency | 21.55 ms |
| Estimated model cost | $0.00 (deterministic graph orchestration) |

## Failed Cases

None — all 40 intents passed with zero constraint violations.
