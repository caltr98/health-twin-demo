# Health Twin · Disclosure lab

[Open the live demo](https://caltr98.github.io/health-twin-demo/) · [Read the research proposal](proposal/README.md) · [Open the architecture diagram](design/README.md)

A clinician wants a heart-rate average. The next average may reveal an individual reading when combined with the first. Select any days in a synthetic week and see what the patient’s policy allows. The two local assistants are scripted. The access ledger is simulated. The app runs entirely in a browser.

## Run locally

Download the [source ZIP](https://github.com/caltr98/health-twin-demo/archive/refs/heads/main.zip), extract the folder, and open **index.html** in a modern browser with Web Crypto (tested in Chrome). The demo runs offline without a build, package installation, or API key. To get the same files using Git:

```sh
git clone https://github.com/caltr98/health-twin-demo.git
cd health-twin-demo
```

If you prefer a local web server, run the following command inside that folder with Python 3, then open [the local demo](http://127.0.0.1:8765/). On systems where Python 3 is named `python3`, use that command in place of `python`. Stop the server with Ctrl+C.

```sh
python -m http.server 8765 --bind 127.0.0.1
```

## Follow a reading back to its wearable

In the patient’s wallet, expand **Wearable credentials (7)**. Open Wednesday, then Thursday to see the change from watch to band. Each device signs a Verifiable Credential (VC) containing the day, unit, encrypted heart rate and encryption-key ID. Expand **Signed VC payload (JSON)** to inspect it. **Resolve wearable DID** shows the key authorized to sign credentials and the linked device profile. Offline, the demo resolves against the bundled documents. The same [watch DID document](ssi/devices/watch/did.json) and [band DID document](ssi/devices/band/did.json) are published on GitHub Pages.

At the assistant desk, expand **Agent Card** for the selected role. The [patient card](ssi/agents/patient/agent-card.json) and [clinician card](ssi/agents/clinician/agent-card.json) describe their skills, example commands and local A2A interface.

## Try a privacy decision

Start in the patient’s wallet and choose any protected day and guessing limit. Select **Switch to the clinician** to request an average over any combination of days. Each decision appears in the clinician’s reply at the assistant desk. Open **Why?** on any reply to see the policy and reasoning for that request. Approved replies include an encrypted receipt. A refusal can offer a shorter window. The first visit opens a guided tutorial. At the assistant desk, send **Protect Sunday** and **Set my guessing limit to 50%** by typing or selecting the suggested message. The patient’s assistant confirms the policy in the conversation. An arrow points to the next control on the fully lit page. Scroll or tab anywhere while a step is open. **Back to tutorial** returns to the current action, and **OK** continues after a result. Choose **Close tutorial** or press Escape to explore freely. Select **Tutorial** in the header to replay it.

For a reproducible example, leave Sunday protected at 50%. Request the full week (451/7 bpm), then Monday through Saturday. The second answer would expose Sunday exactly, so the twin refuses. Accept the Monday–Thursday counteroffer to see why it passes (257/4 bpm; modeled guessing chance 45.97%). These three actions produce three simulated ledger entries. Expand **Encrypted aggregate receipt** on either approval. The twin multiplies the authorized Paillier ciphertexts, decrypts their sum and divides by the day count. A refusal skips aggregation. The wearable signatures authenticate each input. A proof that lets a clinician independently verify the released sum remains part of the research proposal.

At a 60% limit, a five-day substitute is permissible after the full week (52.05% guessing chance). At 50%, that window is refused; the four-day substitute yields 45.97%. Counteroffers use subsets of the original request, preferring the greatest number of days that pass. The user chooses whether to request the substitute.

## What runs

The page follows your device’s light or dark appearance until you choose **Dark mode** in the header. The browser remembers your color preference. The light theme draws on the [NHS digital guidance on colour](https://service-manual.nhs.uk/design-system/styles/colour). Both themes label decisions in words.

At the assistant desk, select **Show privacy formulas** to see how the model evaluates the selected days. Each request highlights its path on the embedded diagram. Use **Pause**, **Next**, or **Replay** to inspect the steps. With reduced motion enabled, use **Next** to advance.

- [Implemented tools and model](implemented/README.md)
- [Planned implementation and research milestones](planned/README.md)
- [Proposal including source notes and technical checks](proposal/README.md)
- [Editable draw.io design and preview](design/README.md)

Run `node --test` from a clean checkout for the automated tests (Node 20+; no npm install). Opening the app itself does not require Node. To issue a separate synthetic fixture set with fresh keys, run `node ssi/generate.cjs ./generated-fixtures` with an empty output directory. The checked-in fixtures reproduce the published example.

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
