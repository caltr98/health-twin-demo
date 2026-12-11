# Health Twin · Disclosure lab

[Open the live demo](https://caltr98.github.io/health-twin-demo/) · [Read the research proposal](proposal/README.md) · [Open the architecture diagram](design/README.md)

A clinician wants a heart-rate average. The next average may reveal an individual reading when combined with the first. Select any days in a synthetic week and see what the patient’s policy allows. The two local assistants are scripted. The access ledger is simulated. The app runs entirely in a browser.

## Reproduce the demo

1. Download the [source ZIP](https://github.com/caltr98/health-twin-demo/archive/refs/heads/main.zip) and extract it, or run `git clone https://github.com/caltr98/health-twin-demo.git`.
2. Open **index.html** in a current desktop browser. The first-visit tutorial opens in your private wallet. Inspect your readings, choose **Protect Sunday**, and apply your **50%** guessing limit. Read your saved policy and select **OK**. Choose **Switch to the clinician** when you are ready. Each request leaves its result on screen until you select **OK**. The walkthrough ends at the ledger. **Back to tutorial** finds your current step and **Tutorial** reopens the guide. If your environment requires HTTP, run `python -m http.server 8000` from the extracted directory and open `http://localhost:8000`.
3. Leave Sunday protected and the guessing limit at 50%. Click **Request average** with all seven days selected. The request is approved. The private average is 451/7 ≈ 64.43 bpm and the modeled chance of guessing Sunday within ±2 bpm rises from 38.29% to 41.09%.
4. Click **Average Mon to Sat**. The second answer would expose Sunday exactly, so the agent refuses. The log shows two decisions, while only the first answer counts toward disclosure. Request the suggested four-day window to obtain a permissible alternative.
5. Click **Reset simulation** to start over. Select nonconsecutive days with the seven buttons, or ask the clinician’s agent `Average Mon, Wed and Fri`. Switch to the patient’s assistant and enter `Protect Wednesday` or `Why?`. Changing policy retains all earlier releases; reset clears the session.

At a 60% limit, a five-day substitute is permissible after the full week (52.05% guessing chance). At 50%, that window is refused; the four-day substitute yields 45.97%. Counteroffers use subsets of the original request, preferring the greatest number of days that pass. The user chooses whether to request the substitute.

## What runs

The page follows your device’s light or dark appearance until you choose **Dark mode** in the header. The browser remembers that choice and whether the tutorial has started before. The light theme draws on the [NHS digital guidance on colour](https://service-manual.nhs.uk/design-system/styles/colour). Both themes label decisions in words.

Select **Show privacy formulas** for the selected window and the protected day. Each request highlights its path on the embedded diagram. Use **Pause**, **Next**, or **Replay** to inspect the steps. With reduced motion enabled, use **Next** to advance.

- [Implemented tools and model](implemented/README.md)
- [Planned implementation and research milestones](planned/README.md)
- [Proposal including source notes and technical checks](proposal/README.md)
- [Editable draw.io design and preview](design/README.md)

Run `node --test` from a clean checkout for the automated tests (Node 20+; no npm install). Opening the app itself does not require Node.

## Reviews of the live demo

ChatGPT and Claude Code reviewed [the published app at revision 906c9fa](https://github.com/caltr98/health-twin-demo/tree/906c9fa).

| Reviewer | Verdict | What was checked |
| --- | --- | --- |
| ChatGPT | Pass | Used the public demo in Chrome. The full week returned 451/7 bpm. The following six-day request was refused. Typing the four-day counteroffer returned 257/4 bpm. The public log contained only request IDs, days and decisions. |
| Claude Code (Opus) | Pass | Wrote an independent browser suite and reviewed its results from the public site. Eight scenarios covered approvals, refusals, repeated requests, policy changes, assistant commands, ledger contents, reset and mobile layout. At a width of 375 px the page had zero horizontal overflow. |

A fresh public clone passed all 16 automated tests. The reviews cover the synthetic demonstration under its stated model assumptions. The [research roadmap](planned/README.md) lists the separate cryptography and live-agent evaluations.

A subsequent usability assessor tested the embedded diagram and formula preview in Chrome at widths of 320, 390 and 1280 pixels. The assessor completed keyboard-only requests, followed the approval and refusal paths, checked manual stepping with reduced motion, and changed the protected day before asking about an earlier decision. All three widths had no horizontal overflow. The updated automated suite passes 17 tests.

## Research and license

Calogero Turco is a member of [Pisa DLT Lab](https://sites.google.com/unipi.it/pisadltlaboratory/team). The lab logo comes from [the lab director’s University of Pisa page](https://pages.di.unipi.it/ricci/) and belongs to the lab.

The seven values are a fixed, invented example, not participant data. The prototype runs a model-based calculation. Its assumptions and limits are in [implemented/](implemented/README.md). Code is released under the [MIT License](LICENSE). References and external works linked from the proposal retain their original terms.
