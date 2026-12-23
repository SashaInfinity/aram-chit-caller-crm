# Connecting real services

Every connector in the app is simulated: it contacts nothing and stores no key. Use this guide when Aram Chit Funds authorises a real connection.

## Before any connection

1. Written approval from the business, and an account in the business's own name.
2. A recorded consent message in Tamil and English, checked by a legal adviser against current Indian data protection and telecom rules.
3. The self-hosted server behind HTTPS. **Never put a provider key in the browser build**, because visitors can read it.
4. Keys in environment variables on the server. `.env` files are ignored by Git.

## Where each connector plugs in

Each adapter runs on the server and ends in a normal command, so permissions, consent rules, workflows and the audit log still apply.

| Connector | Input | Hands over to the app | Must check |
|---|---|---|---|
| Phone system | Provider webhook when a call ends | `call.log` with the consent answer and an audio id | Webhook signature, repeated deliveries, consent flag |
| Speech to text | Consented audio | `transcript` lines labelled `Agent:` and `Caller:` | Tamil accuracy, where audio is stored, deletion |
| AI analysis | Transcript | The `AnalysisBody` shape in `src/core/types.ts` | Reject any other field. Keep the no-eligibility rule |
| WhatsApp and SMS | An approved next step | A message a person sends | Opt-in, approved templates |
| Calendar | A task with a due date | An event | No full names in shared titles |

`analyze()` in `src/core/analyze.ts` is the simulated analyser. A real one replaces that call and keeps the same output, so the review screen does not change.

## Costs

The demo and the self-hosted server need no paid service. Speech, AI, phone and messaging providers charge by use. Get current prices from each provider before choosing.
