# Trust and controls

What the product does to keep a human in charge, how each control works, and what it does **not** claim.
Everything here is implemented and tested; the tests are named so you can find them.

## 1. A person decides (by default)

- Every write action (`draft_reply`, `create_followup`) pauses the agent at an approval gate
  (`HumanInTheLoopMiddleware`). The reviewer can **approve, edit or reject**.
- An edit can change only the text field. The server builds the edited action itself, so an edit can
  never point a reply at a different ticket (`tests/test_approvals.py`).
- Exactly one decision per proposed action is required, or the request is refused (`422`).
- Only the user who started a conversation can approve its actions (`tests/test_threads_and_mail.py`).
- A paused approval is stored in Postgres (LangGraph checkpointer), so it survives a server restart.

## 2. Sources, checked by the server

A reply names the knowledge articles it relied on (`sources`). The server believes only articles that
`search_knowledge` actually returned in that run. Invented citations show as "no source" and the reviewer
sees a warning. This is a **warning and a gate for autonomy**, not a guarantee that the text is correct
(`tests/test_sources.py`, eval metric `cites_sources`).

## 3. Earned autonomy (opt-in)

- Off by default. A rule covers **one action type plus one cited document**.
- A person can switch a rule on only after 5 human approvals in a row with no edit and no rejection.
- It never fires on a reply with no verified source, or when any action in the same pause is not covered.
- Every automatic decision is a row in `decisions` with `auto = true`; turning a rule on or off is logged
  in `autonomy_events`. A rule can be turned off at any time (`tests/test_autonomy.py`).

## 4. Edit-to-learn

When a reviewer edits a draft, the correction is grouped by the article it cited. A model drafts a suggested
article update **on request**; the knowledge base changes only when a person clicks Apply. Nothing is
rewritten automatically.

## 5. One approval, many tickets

Look-alike open tickets are grouped (embedding similarity). A person approves one drafted reply; the server
personalizes the greeting per customer (`{name}`), refuses a draft that greets one customer by name, never
re-sends to a ticket that is no longer open, and records a separate decision, email and status change for
each ticket (`tests/test_bulk.py`).

## 6. Shadow mode (backtest)

Runs the agent over a random sample of open tickets **only up to the approval pause**: nothing is resumed,
sent, approved or logged as a decision, and each temporary conversation is deleted. "Correct" is reported
only where a ground truth exists (the demo tickets); other tickets are "not scored". Every number is
shown with its definition. It is a small-sample smoke test, not a guarantee (`tests/test_shadow.py`).

## 7. Audit, disclosure, retention

- **Audit trail:** every approve, edit, reject and automatic approval is recorded with who decided, when,
  and (for edits) the original and edited text. **Export CSV** on the Activity page; cells that start with
  `= + - @` are defused so a spreadsheet cannot run them as formulas (`tests/test_compliance.py`).
- **AI disclosure:** the server appends a configurable line (`AI_DISCLOSURE`) to every outgoing email, so
  the model cannot omit it. It can be switched off explicitly, and each send records whether it was included.
- **Retention (opt-in, off by default):** `RETENTION_DAYS=N` deletes conversation memory older than N days,
  including the LangGraph checkpoint tables. It never deletes a conversation still waiting for a human. The
  audit trail itself is kept. Run on a schedule with `python -m scripts.purge_old_data`.

## What this is not

- Not a legal or regulatory compliance claim. The EU AI Act's transparency duties for chatbots already
  apply; this gives you a disclosure line and a record, and whether your use is "high-risk" is a question for
  a lawyer.
- One shared workspace: there are no organizations or roles yet, so everyone signed in sees the same
  tickets, knowledge base and audit trail.
- The free LLM tier has daily request caps (Groq: 100 requests/day for the default model). A 12-ticket
  backtest needs about 50. Use a paid tier for real use.
- Embedding search is a small model: it can rank a close-but-wrong article first (see the backtest).
