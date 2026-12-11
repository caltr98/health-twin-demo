# Health twin protocol

The diagram follows one request from a clinician's assistant to the numerical answer or refusal. Open the editable source in diagrams.net with **File → Open From → Device**. The SVG preview opens in a browser and uses selectable text.

![Sequence diagram showing the patient assistant, private health twin, risk check, clinician agent and simulated public access log.](health-twin.svg)

[Editable draw.io source](health-twin.drawio) · [Full-size preview](health-twin.svg)

## Reading the sequence

1. The twin verifies seven signed reading credentials, including three from a watch and four from a band. Each issuer DID leads to its signing key and device profile. The patient assistant sets the protected day and guessing threshold.
2. The clinician assistant requests an average for selected days. The risk check considers the candidate together with every authorized release, including information that recipients could share.
3. The simulated log records the selected days and the decision. On approval, the twin combines the selected Paillier ciphertexts, decrypts the sum and returns the mean in the private response. A refusal withholds it. A suggested alternative goes through its own check before release.

For example, after receiving the average for all seven days, a recipient who also knows the first six days' average could compute Sunday's reading as seven times the weekly average minus six times the shorter average. At a 50% limit, this second request fails. The mean over the first four days is one possible substitute. Under the demo's independent Gaussian model with standard deviation 4 bpm and tolerance ±2 bpm, this substitute leaves roughly a 46% chance of guessing Sunday's reading within tolerance.

## Relationship to Extended CAVS

This original drawing adapts the project author's **CAVSExteended.drawio**, specifically its **Pagina-1** page. That reference organizes certification, competence proof and statement diffusion into lettered phases and numbers the messages between actors. Here the three phases cover holding the readings and policy, checking disclosure, and delivering the result. Separate lifelines identify who chooses the policy, calculates risk, receives the answer and sees the public record.

## Demo and proposed system

Both assistants publish A2A Agent Cards describing their roles, skills and local message interfaces. Deterministic stubs handle their commands. The wallet, risk check and simulated public log share one browser session. The private answer and public log are separate views of synthetic data, so anyone running the demo can inspect its source and state. Refused requests appear in the log while only approved queries contribute to prior exposure.

The proposal adds credentials from actual wearables, homomorphic signatures over readings, an independently verifiable aggregate and a blockchain contract. Deploying those components and benchmarking external AI models are separate implementation tasks.
