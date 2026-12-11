# Implemented in this release

The visitor acts as a patient and as a clinician’s requester across one synthetic Monday–Sunday week. The two roles share a browser so the visitor can inspect the patient’s chart. This is a demonstration interface, not a confidentiality boundary between real people.

| Part | Behavior in the demo |
| --- | --- |
| Patient wallet view | Inspect seven invented readings in bpm: 62, 64, 61, 70, 63, 65, 66. Choose the day and guessing limit in the patient-only policy editor. Switch to the clinician to request an average over any nonempty subset. |
| Patient assistant | Local rules interpret day selections and explain the most recent decision. Changing the protected day or the strict 50% / 60% limit retains all previous answers. |
| Clinician agent | Local rules request an exact mean for the selected days. The agent reports an approval, refusal or possible shorter window. A proposed alternative goes through authorization when requested. |
| Disclosure check | Compare the probability of one optimal guess within ±2 bpm with the patient's threshold. All earlier approved answers are available to a single pooled observer. |
| Simulated public ledger | One record per request, including refusals. Each record contains a sequence number, requested days and decision. Private averages appear in the assistant desk. Session data is held in browser memory and clears on reset or reload. |

## Calculation

The teaching model assumes seven independent Gaussian readings with a public standard deviation of 4 bpm. The fixed synthetic values are used to compute answers; approvals depend on the days requested and previously authorized. The example assumes no additional private side information.

For the selected protected day, let **e** be its unit vector. Each disclosed mean provides a row with equal weights for the selected days. Scaling a row to sum weights preserves its linear span because the number of days is known. The engine orthogonalizes the released rows and the proposed row, obtains an orthonormal basis **Q**, and calculates the residual standard deviation:

```text
s = 4 × norm(e − projection of e onto span(Q))
P(within 2 bpm) = erf(2 / (sqrt(2) × s))
```

If s = 0, the day is exactly recoverable and its guessing probability is 1. The conditional mean maximizes the success probability. Release requires a probability strictly below the selected limit. Duplicate queries do not increase the span. Only authorized queries count as disclosures. Declining a request still creates a metadata log entry.

The simulated ledger is mutable local application state. The browser does not implement credential issuance, homomorphic signatures, clinical decisions, real model inference or a live blockchain. The diagram distinguishes the research architecture from this release.
