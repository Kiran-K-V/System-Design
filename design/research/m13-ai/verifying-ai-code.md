# Fact sheet: Verifying AI-written code

Lesson 5, `verifying-ai-code`. Researched 2026-12-02 from fetched pages. UNVERIFIED means not confirmed.

## 1. Core facts

- Meta's TestGen-LLM keeps a generated test only if it builds, passes its first run, passes all five repeat runs, and raises coverage. https://arxiv.org/html/2402.09171
- The paper says the tool cannot tell a real bug from a faulty assertion. It does not check assertions automatically. Reviewers rejected some diffs for missing assertions. https://arxiv.org/html/2402.09171
- Meta's ACH (2025) writes a few faults tied to one concern, such as privacy, then tests that catch them. An LLM judge flags equivalent mutants. https://arxiv.org/html/2501.12862v1
- The MUTGEN paper says some suites reach 100% coverage with a 4% mutation score. https://arxiv.org/abs/2506.02954
- Google runs mutation testing on changed code during mandatory code review. https://research.google/pubs/state-of-mutation-testing-at-google/
- Hypothesis is "the property-based testing library for Python." It picks inputs, including edge cases. https://hypothesis.readthedocs.io/en/latest/
- fast-check runs an assertion over generated cases and shrinks a failure to the smallest failing input. https://fast-check.dev/docs/introduction/
- Testcontainers runs throwaway real databases and brokers in Docker. The page is promotional and gives no isolation details. https://testcontainers.com/
- Stryker: a mutant is killed if a test fails and survives if all tests pass. https://stryker-mutator.io/docs/
- mutmut runs mutants through pytest. `mutmut browse` shows survivors. https://github.com/boxed/mutmut
- Pact checks "each application in isolation," without deploying the whole system. https://docs.pact.io/
- k6 covers spike, stress and soak tests. https://grafana.com/docs/k6/latest/ Locust scripts users in Python. https://docs.locust.io/en/stable/what-is-locust.html

## 2. Numbers that matter

| Figure | What it measures | Date | Source |
|---|---|---|---|
| 75% / 57% / 25% | Test classes (86 components) that build / pass reliably / raise coverage | arXiv 14 Feb 2024 | TestGen HTML |
| 11.5% or about 10% | Classes improved. Abstract says 11.5%; body says 196 of 1,979. UNRESOLVED | Feb 2024 | TestGen HTML |
| 73% | TestGen recommendations accepted by Meta engineers | Feb 2024 | TestGen HTML |
| 9,095 / 4,660 / 571 | ACH mutants that build and pass / non-equivalent (51%) / privacy tests. Body Table 2 lists 31,677 generated; conflicts with abstract | arXiv 22 Jan 2025 | ACH HTML |
| 73% / 36% | ACH tests accepted / judged privacy-related (sample of 175) | Jan 2025 | ACH HTML |
| 100% vs 4% | Coverage vs mutation score in one suite | arXiv 3 Jun 2025 | https://arxiv.org/abs/2506.02954 |
| 216,300 / 86% | LLM test cases studied / compile failure rate reached | arXiv 28 Jun 2024 | https://arxiv.org/abs/2407.00225 |
| about 30% / 6,000 | Google diffs processed / engineers on mandatory review | Page lists 2017, cited 2018 | Google pub page |

## 3. Trade-offs

- Real databases are slower than mocks and need Docker. Mocks test only your assumption. (Synthesis.)
- Mutation testing costs compute. Google limits it to changed lines.
- A test that passes its first run can lock in a bug. A human must check intent.
- TestGen calls line coverage "an expedient proxy" for improvement.
- Equivalent mutants add noise. The ACH judge had recall 0.47 before pre-processing.

## 4. Common interview probes

- "How do you know an AI test is useful?" Wrong: "It passes and coverage rises." Better: it must fail when the code breaks.
- "Coverage or mutation score?" Wrong: "The same thing." Better: coverage shows lines ran. Mutation score shows whether tests notice a change.
- "Is contract testing end-to-end testing?" Wrong: "Yes." Better: each side is checked against a shared contract.

## 5. Real-world examples

- Meta TestGen-LLM and ACH: links in Section 1.
- Google mutation testing in code review: https://research.google/pubs/state-of-mutation-testing-at-google/

## 6. Animation ideas

A. Mutant survives, then dies
1. A line reads `if (total > limit)`.
2. A tool flips `>` to `>=`. A mutant chip appears.
3. The suite runs. Green ticks appear.
4. The chip turns red (survived). A banner says no test checks the boundary.
5. A boundary assertion is added.
6. The suite runs again. The chip turns green (killed). The score rises.

B. Filter gates for AI tests
1. Candidate tests enter a pipe.
2. Gate "Builds" removes tests that do not compile.
3. Gate "Passes" removes failing tests.
4. Gate "Repeats" removes tests that fail in any of five runs.
5. Gate "Adds coverage" removes tests that add nothing.
6. Survivors join the test file. Show no counts; the paper gives none per gate.

## 7. Diagnose puzzles (hypothetical)

1. Incident: An AI test for `applyDiscount` passes for months. A member-discount bug ships. The test asserts only that a mocked pricing call happened. Root cause: a tautological test.
2. Incident: Line coverage rises from 70% to 95%. A sign flip ships and no test fails. Root cause: tests assert only "not null."

## 8. Sources

Fetched and loaded:
- https://arxiv.org/html/2402.09171
- https://arxiv.org/abs/2501.12862
- https://arxiv.org/html/2501.12862v1
- https://arxiv.org/abs/2506.02954
- https://arxiv.org/abs/2407.00225
- https://arxiv.org/abs/2102.11378
- https://research.google/pubs/state-of-mutation-testing-at-google/
- https://hypothesis.readthedocs.io/en/latest/
- https://fast-check.dev/docs/introduction/
- https://testcontainers.com/
- https://stryker-mutator.io/docs/
- https://github.com/boxed/mutmut
- https://docs.pact.io/
- https://grafana.com/docs/k6/latest/
- https://docs.locust.io/en/stable/what-is-locust.html

UNVERIFIED or not fetched: the FSE 2024 program page (dates conflict); any figure for tautological assertions or tests changed to pass (no fetched page gave one); Hypothesis shrinking details; Testcontainers isolation.
