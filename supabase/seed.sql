-- Sample data so you can exercise the tools locally end-to-end.
-- Fixed UUIDs so you can copy them straight into tool calls.

insert into customers (id, name, email, notes) values
  ('11111111-1111-1111-1111-111111111111', 'Asha Rao', 'asha@acme.test',
   'Pro plan since 2025. Prefers email. Had one billing dispute, resolved.')
on conflict (id) do nothing;

insert into tickets (id, customer_id, subject, body, status) values
  ('22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111',
   'Charged twice for December',
   'I see two charges for my December subscription. Please refund the duplicate.',
   'open')
on conflict (id) do nothing;

insert into knowledge_docs (title, content) values
  ('Refund policy',
   'Duplicate charges are always refunded in full within 5-7 business days. '
   'Agents may issue a duplicate-charge refund without manager approval.'),
  ('Billing disputes',
   'For billing disputes, verify the charge in the payments dashboard, confirm '
   'the duplicate, then issue the refund and send a confirmation email.')
on conflict do nothing;

-- ---- More realistic queue (idempotent: fixed ids / guarded inserts) ----
insert into customers (id, name, email, notes) values
  ('11111111-1111-1111-1111-111111111112', 'Daniel Okafor', 'daniel@northwind.test',
   'Team plan admin, 14 seats. Contacted support twice this quarter.'),
  ('11111111-1111-1111-1111-111111111113', 'Mei Tanaka', 'mei@brightloop.test',
   'Pro plan since 2024. Annual billing. No previous tickets.'),
  ('11111111-1111-1111-1111-111111111114', 'Lucía Fernández', 'lucia@helio.test',
   'Free trial, day 12. Evaluating for a 40-person team.')
on conflict (id) do nothing;

insert into tickets (id, customer_id, subject, body, status) values
  ('22222222-2222-2222-2222-222222222223', '11111111-1111-1111-1111-111111111112',
   'Locked out after enabling two-factor',
   'I turned on 2FA yesterday and lost my phone. I cannot sign in and I need access to approve payroll today.',
   'open'),
  ('22222222-2222-2222-2222-222222222224', '11111111-1111-1111-1111-111111111113',
   'Downgrade from Pro to Starter',
   'We only use two features now. Please move us to Starter at the next renewal and confirm what we get back, if anything.',
   'open'),
  ('22222222-2222-2222-2222-222222222225', '11111111-1111-1111-1111-111111111114',
   'Can you extend our trial?',
   'We need another week to finish security review with our IT team before we can buy. Is an extension possible?',
   'pending')
on conflict (id) do nothing;

insert into knowledge_docs (title, content)
select v.title, v.content from (values
  ('Account recovery and 2FA lockouts',
   'If a customer lost their second factor, verify identity by matching the account email and the last four digits of the card on file, then reset 2FA and send a recovery link valid for 30 minutes. Never disable 2FA without verification. Escalate to security if verification fails.'),
  ('Plan changes and downgrades',
   'Downgrades take effect at the next renewal date. No prorated refund is issued for unused time on annual plans. Confirm the new plan features and price in writing before scheduling the change.'),
  ('Trial extensions',
   'Agents may extend a trial once, by up to 7 days, when the customer is in an active security or procurement review. Longer extensions need manager approval. Log the reason on the account.')
) as v(title, content)
where not exists (select 1 from knowledge_docs k where k.title = v.title);
