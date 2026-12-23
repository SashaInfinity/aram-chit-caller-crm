# Aram Call Desk: call review and CRM (concept demo)

A standalone web app for a chit fund office. Consented Tamil and English calls become a transcript, a draft summary, a mood reading and next steps. A person checks each draft before it creates any work.

**This is a design concept, not an official Aram Chit Funds service.** Every person, number, call and voice is synthetic. Phone numbers start with 0, so none can be dialled. No logo is used, because no verified one was available.

**Demo:** https://sashainfinity.github.io/aram-chit-caller-crm/

## What works

| Area | What you can do |
|---|---|
| Calls | Inbox, missed calls, log a call, play audio in step with the transcript, English translations |
| AI draft (simulated) | Summary in English and Tamil, topics, mood, next steps, confidence, the lines behind each reading. Edit, dismiss, restore, approve |
| People | Leads and members, profile, history, tags, bulk edits, saved segments with live counts |
| Pipeline and tasks | Drag or menu moves, due dates, reminders, calendar files |
| Workflows | Five rules that run, a diagram, and a sample run |
| Oversight | Analytics, four roles with editable permissions, tamper-evident audit log |
| Privacy | Consent gate, withdrawal that deletes content, retention, erasure |

It never dials anyone and never assesses creditworthiness or eligibility. If a caller raises those, the draft says to refer them to a manager.

## Run it

Needs Node 22.18 or newer.

```sh
npm install
npm run dev          # browser-only demo
npm test             # logic, security, server and contrast tests
npm run build && npm run test:e2e   # browser tests on desktop and mobile, using installed Chrome
```

### Self-hosted, with real sign-in

The browser demo keeps data in one browser, so its roles are for demonstration only. The included server enforces the same rules away from the browser. It uses only Node and SQLite.

```sh
npm run build:server
npm run server:user -- "Name" owner    # asks for a password
npm run server                         # http://127.0.0.1:8787
```

Before real use, read [docs/integrations.md](docs/integrations.md) and [docs/security.md](docs/security.md).

## How it fits together

```mermaid
flowchart LR
  A[Call ends] --> B{Said yes to recording?}
  B -- No --> N[Written note only]
  B -- Yes --> C[Transcript] --> D[AI draft] --> E[Person edits and approves]
  D -- Unhappy --> M[Manager alert]
  E --> T[Tasks with due dates]
  E --> P[Pipeline]
```

- `src/core`: rules shared by the demo and the server. `engine.ts` is the only way to change data.
- `src/screens`, `src/ui`: the interface and its illustrations, which are drawn in code.
- `server`: sign-in, storage and audio for self-hosting.
- `tools/make_audio.py`: makes the demo voices offline with Kokoro and eSpeak NG phonemes.
