# Local agent cards

The [patient card](patient/agent-card.json) and [clinician card](clinician/agent-card.json) describe two scripted agents in the Health Twin demo. Open the **Agent Card** disclosure at the assistant desk to inspect or download the selected agent’s card. The ordinary text commands use these same local interfaces.

The documents follow the [A2A 1.0 Agent Card data model](https://a2a-protocol.org/v1.0.0/specification/#441-agentcard). The custom `HealthTwinBrowser` binding implements a synchronous, in-process subset of [Send Message](https://a2a-protocol.org/v1.0.0/specification/#311-send-message). Its two addresses are `health-twin://agents/patient` and `health-twin://agents/clinician`. The app routes these addresses in JavaScript without network calls. Both identities are role labels for this local simulation. There is no remote A2A server, agent authentication, or signed Agent Card.

The local adapter accepts a `{message}` request containing a unique `messageId`, sender role `ROLE_USER`, and one plain-text part. It selects the parser for the addressed agent and passes its result to the app’s command handler. The response contains a fresh message with `ROLE_AGENT` and one text part. A patient can ask to protect a weekday. A clinician can ask for an exact aggregate, which still passes through the twin’s disclosure check. Both roles can ask for an explanation. The app rejects commands outside the selected role. The local adapter handles standalone text messages only.

The downloadable JSON and the browser’s in-memory copies must match. Run `node --test tests/agent-cards.test.cjs` from the repository root to verify the two copies and both routing paths.
