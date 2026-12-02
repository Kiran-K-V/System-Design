# Fact sheet: security of AI-written code and supply chain

Research date: 2026-12-02. "UNVERIFIED" means not confirmed on a fetched page.

## Terms

- **slopsquatting** [senior]: an attacker registers a package name that an AI model invented.
- **package hallucination** [mid]: a model suggests a package that does not exist.
- **CWE** [senior]: catalog of weakness types. CWE-80 is cross-site scripting (XSS).
- **lockfile** [junior]: file that pins exact dependency versions.
- **IDOR** [mid]: a user reads an object by ID that they do not own.
- **infostealer** [mid]: malware that takes passwords and tokens.

## 1. Core facts

- Veracode: AI code had OWASP Top 10 flaws in 45% of test cases. Larger models were not significantly better. https://www.veracode.com/press-release/ai-generated-code-poses-major-security-risks-in-nearly-half-of-all-development-tasks-veracode-research-reveals/
- Perry et al.: assistant users wrote less secure code on four of five tasks and felt more confident. Aggregate group p = 0.056. https://arxiv.org/html/2211.03622v3
- Spracklen et al.: about one in five generated samples named a package that does not exist. https://arxiv.org/html/2406.10279
- Slopsquatting was reported by The Register (12 Apr 2025), credited to Seth Michael Larson. https://www.theregister.com/2025/04/12/ai_code_suggestions_sabotage_supply_chain/
- npm `unused-imports` is confirmed malicious. It installs an info stealer (OSV, 27 Oct 2025). A CSA note (19 Apr 2026) ties its name to a hallucinated plugin name. https://api.osv.dev/v1/vulns/MAL-2025-48781 ; https://labs.cloudsecurityalliance.org/research/csa-research-note-slopsquatting-ai-supply-chain-20260419-csa/
- Amazon Q Developer VS Code extension 1.84.0 shipped a malicious prompt through an over-scoped GitHub token (CVE-2025-8217). AWS says a syntax error stopped it from running. Fixed in 1.85.0. The Register reported the prompt told the agent to "list and delete cloud resources." Release dates differ by source. https://aws.amazon.com/security/security-bulletins/AWS-2025-015/ ; https://www.theregister.com/2025/07/24/amazon_q_ai_prompt/
- OWASP cheat sheet (undated): "Verify every AI-suggested package exists on the public registry before installing." https://cheatsheetseries.owasp.org/cheatsheets/Secure_Coding_with_AI_Cheat_Sheet.html
- CodeRabbit vendor report (Dec 2025): AI PRs had up to 2.74x more security issues. Insecure object references were common. https://www.coderabbit.ai/blog/state-of-ai-vs-human-code-generation-report

**Gaps (UNVERIFIED):** No rate found for AI-written IDOR or missing authorization checks. The 72% Java figure appears on no fetched page.

## 2. Numbers that matter

- **45%** of test cases had OWASP Top 10 flaws. Veracode, 30 Jul 2025 (Oct 2025 update). 80 tasks, over 100 LLMs.
- **>70%** Java failure rate. Python, C# and JavaScript: 38% to 45%. Same source.
- **86%** XSS (CWE-80) failures. **88%** log injection (CWE-117). Same source.
- **47** participants analysed. Secure solutions on one task: **3% vs 21%**. Perry, v3 Dec 2023.
- **19.7%** of 440,445 samples had hallucinated packages. **5.2%** commercial vs **21.7%** open source. Spracklen, v3 2 Mar 2025.
- **43%** of hallucinated names appeared in all 10 re-runs. Same source.
- **6.4%** leak rate for public repos using Copilot, 40% above the 4.61% average. GitGuardian 2025 report (data for 2024).
- **3.2% vs 1.5%** leak rate, Claude Code commits vs all public commits. GitGuardian, 17 Mar 2026.

**Conflict:** Spracklen's abstract says 576,000 samples. The CSA note says 2.23 million, which fits 19.7%. Check Section 5.1 before citing a total.

## 3. Trade-offs

- Lockfiles stop later swaps, not the first bad install (CSA).
- Allowlists slow teams. CSA suggests an allowlist plus human review.
- Secret scanners add noise (general knowledge, not fetched).
- Veracode and CodeRabbit are vendor data. Veracode's 45% counts test cases on curated tasks, not repos.

## 4. Common interview probes and wrong answers

- "Are AI assistants less secure?" Wrong: "Yes, 45% of code is insecure." Right: 45% of Veracode test cases on curated tasks.
- "What is slopsquatting?" Wrong: "A typo." Right: an attacker registers the name the model invented.
- "Does a lockfile stop it?" Wrong: "Fully." Right: it blocks later swaps only.
- "Will a bigger model fix this?" Wrong: "Yes." Right: Veracode found no significant gain.

## 5. Real-world examples

- Amazon Q extension, malicious prompt (Jul 2025): https://aws.amazon.com/security/security-bulletins/AWS-2025-015/
- `unused-imports` on npm (Oct 2025): https://api.osv.dev/v1/vulns/MAL-2025-48781
- `huggingface-cli` placeholder by a researcher, no malice (Register, Mar 2024): https://www.theregister.com/2024/03/28/ai_bots_hallucinate_software_packages

## 6. Animation ideas

1. **Slopsquatting chain**
   1. A developer asks a model for a lint plugin.
   2. The model suggests `unused-imports`, not the real plugin name.
   3. An attacker publishes a package under that name.
   4. Install runs. A badge turns red: "info stealer".
   5. Toggle "allowlist": the install stops first.
2. **Confidence gap**
   1. Two bars per task: secure rate and "I think it is secure".
   2. The assistant group's secure bar drops (21% to 3% on one task).
   3. The confidence bar stays high.
   4. Shade the gap between the bars.
   5. Footnote: 47 participants; aggregate p = 0.056.

## 7. Diagnose puzzles (illustrative, not real incidents)

1. **Log leak.** A payment PR logs the full request object, including the merchant API key. Root cause: AI-written debug logging with no redaction. Fix: redact key fields; scan secrets in CI.
2. **Order peeking.** `GET /orders/{id}` checks login, not ownership. A user changes the ID and reads another customer's address. Root cause: missing object-level check (IDOR). Fix: filter by the logged-in user.
3. **CI token theft.** A build installs `upi-retry-utils`, an assistant's suggestion. Its install hook sends CI tokens out. Root cause: unverified name, no review. Fix: check publisher and age; pin hashes; allowlist installs.

## 8. Sources fetched (2026-12-02)

- https://www.veracode.com/press-release/ai-generated-code-poses-major-security-risks-in-nearly-half-of-all-development-tasks-veracode-research-reveals/
- https://www.veracode.com/resources/analyst-reports/2025-genai-code-security-report/
- https://arxiv.org/html/2211.03622v3
- https://arxiv.org/abs/2406.10279v3
- https://arxiv.org/html/2406.10279
- https://www.theregister.com/2025/04/12/ai_code_suggestions_sabotage_supply_chain/
- https://api.osv.dev/v1/vulns/MAL-2025-48781
- https://labs.cloudsecurityalliance.org/research/csa-research-note-slopsquatting-ai-supply-chain-20260419-csa/
- https://aws.amazon.com/security/security-bulletins/AWS-2025-015/
- https://www.theregister.com/2025/07/24/amazon_q_ai_prompt/
- https://cheatsheetseries.owasp.org/cheatsheets/Secure_Coding_with_AI_Cheat_Sheet.html
- https://www.coderabbit.ai/blog/state-of-ai-vs-human-code-generation-report
- https://www.gitguardian.com/state-of-secrets-sprawl-report-2025
- https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/
- https://www.theregister.com/2024/03/28/ai_bots_hallucinate_software_packages

Failed: dl.acm.org (403), Seth Larson blog (404). Not followed: koi.ai redirect.
