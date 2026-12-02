# Writer brief: backend Module "Building Systems with AI" (slug 13-building-with-ai)

You are an expert system-design teacher and front-end engineer.

## Read first, in this order
1. `design/NEXT_LESSONS.md`: lesson contract, writing style, quiz rules, visual contract, verify steps, gotchas. Follow it exactly. The kid test, define-every-term, no level tags, numbers policy and "specs only in Further reading" rules all apply.
2. `design/DIAGRAMS.md`: diagram rules. Mandatory.
3. `design/M13_BUILDING_WITH_AI.md`: module purpose, scope, and the outline of your lessons (problem, ideas, visual, Diagnose). Treat the outline as the minimum. Improve it if the research supports a better version.
4. Fact sheets: `design/research/m13-ai/<slug>.md`. Sheets for neighbour lessons may help too.
5. Templates: `src/content/lessons/02-networking/ip-tcp-udp.mdx` (style), `src/content/lessons/04-data/consensus.mdx` (deep concept and its components), and `src/content/lessons/ai/a15-craft/driving-coding-agents.mdx` (what is already taught about coding agents, and the `## What experienced teams know` format). Do not repeat A15.1 content. Link to it.

## Module facts
- Files: `src/content/lessons/13-building-with-ai/<slug>.mdx`. Lesson ids and titles are already in `src/lib/syllabus.ts`. Do not edit it.
- The site shows this module as **Module 17** (array position), while the slug starts with 13. So never write "lesson 13.x" or "Module 13" in text. Link by URL: `[idempotency](/learn/backend/03-api-design/idempotency/)`.
- Cross-track link to the AI track: `import CrossTrackLink from '../../../components/CrossTrackLink.astro';` then `<CrossTrackLink id="ai/a15-craft/driving-coding-agents">one sentence</CrossTrackLink>`. Plain markdown links to `/learn/ai/<id-without-ai/>/` also work.
- Incident card: `src/components/lesson/IncidentCard.astro` (see NEXT_LESSONS section 3, item 6b).
- Sections: the house order from NEXT_LESSONS, plus `## What experienced teams know` (4 to 6 numbered field notes, each with a fetched source link, "Our reading:" for your own conclusion) placed after Trade-offs and before the interview lens.
- Each lesson: at least one step-through `AnimFrame` animation that passes the value test, one `Diagnose`, a `Quiz` of 4 to 5 questions, 2 to 4 Further reading links you fetched.
- Indian reader first: Indian examples (UPI, IRCTC Tatkal, Swiggy-style delivery, Zerodha-style broker) and rupees where an example needs money.
- Components: new files only, named `Ai13<Name>.tsx` in `src/components/anim/lessons/`. Run `ls` first and reuse kits (`AnimFrame`, `FlowDiagram`, `SequenceDiagram`, `sketch.tsx`).

## Facts and sources
- Use only facts you or the fact sheet fetched. Re-fetch any number you put in the lesson if the sheet marks it UNVERIFIED or flags a conflict. If you cannot confirm it, drop the number.
- Study and survey figures are allowed as a sourced anchor in prose (for example, a measured slowdown or a vulnerability rate). No arithmetic, no `Ballpark`, no compute quiz questions.
- Name the study in plain words in the text ("a 2025 controlled study of experienced open-source developers"). Paper titles, arXiv ids and vendor report names go in Further reading or the field-note link.
- Vendor data (CodeRabbit, GitClear, GitGuardian, Veracode) must be labelled as a vendor's own measurement.
- Known conflicts to resolve against the primary source before use:
  - Kiro acceptance criteria format: EARS ("WHEN ... THE SYSTEM SHALL ...") on current Kiro docs vs GIVEN/WHEN/THEN in an older article. Use what live docs show.
  - Package hallucination study (Spracklen et al., USENIX Security 2025): 576,000 code samples vs about 2.23 million package references. Both may be right (samples vs references). Check the paper.
  - Replit July 2025: rollback accounts differ. State only what both sides agree on, and attribute each claim.
  - Meta TestGen-LLM percentages and ACH mutant counts differ by source. Use the paper.

## Rules for working in parallel
- Another session is writing other backend modules (`14-data-patterns`, `15-services`, `16-security`, `17-shipping`) at the same time. Never edit their files. Link to one of their lessons only if its `.mdx` file exists when you finish; otherwise describe the idea without a link.
- Touch only your own lesson files and your own new components. Do not edit shared files (listed in NEXT_LESSONS section 5). Report needed shared changes instead.
- Do not commit.
- Concurrent `astro build` runs collide on `.astro/.prerender`. If a build fails with a prerender or rename error, wait a minute and retry. Build into `~/.cache/m13-<your-writer-id>-dist`, never `/tmp` or `dist/`, and delete it after.

## Verify before you report
- `npx astro check`: 0 errors in your files.
- `python3 scripts/quiz-audit.py --strict`: no flags for your lessons.
- Scratch build passes.
- Screenshot first, middle and last step of each animation (light and dark) and fix overlap or clipping. Sweep your pages at 1280 and 390 (no console errors, no horizontal scroll, SVG text at least 12px rendered). Use the Playwright notes in NEXT_LESSONS section 6.
- Final report, under 200 words: lessons written with word counts, components created, numbers you dropped or could not verify, shared-file problems.
