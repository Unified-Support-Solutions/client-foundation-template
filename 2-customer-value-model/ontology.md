# Ontology

The meaning of the words we use. Each term has one section. Keep the labels exactly as written: the session hooks read this file.

- **says**: the words people actually type, separated by commas. Add odd plurals (companies). Write acronyms in capitals (ARR); capitals match exactly.
- **means**: one line. Write only what is true here. For a retired term: "Retired. Use <term> instead."
- **kind**: thing, field, value, number or rule. Optional.
- **values**: for a field, its allowed options, separated by commas. Optional.
- **not**: the word it is often confused with, and the difference. Optional.
- **lives in**: system · object · field or rule. If it lives in more than one place, separate them with ";". The first one wins when they disagree.
- **owner**: the person to ask. Their file is in `3-intelligence/people/`.
- **related**: other terms in this file.
- **status**: `confirmed`, `to-confirm` or `retired`. Claude treats a `to-confirm` term as a question, not a fact.
- **checked**: the date the owner last confirmed it (YYYY-MM-DD).
- **source**: where it came from: interview, a document, or an import. Optional.

Every line that starts with "## " is a term. Put notes outside this file.

The three terms below are examples. Replace them with your own.

## Active customer
- says: active customer, active account, live customer, current client, paying customer
- means: A company with a contract in force and an invoice in the last 90 days.
- kind: thing
- not: Churned customer. A company that is still in contract but has no invoice in 90 days is not active; ask the owner.
- lives in: Billing · Contract · end date in the future; CRM · Company · lifecycle stage = Customer
- owner: [TO CONFIRM]
- related: Churned customer, Account hierarchy
- status: to-confirm
- source: kit example

## Churned customer
- says: churned, churn, lost customer, cancelled account
- means: A company whose contract ended and was not renewed.
- lives in: CRM · Company · churn date is set
- owner: [TO CONFIRM]
- related: Active customer
- status: to-confirm
- source: kit example

## Account hierarchy
- says: parent company, parent companies, child account, account hierarchy, subsidiary, subsidiaries
- means: How a parent company and its locations or subsidiaries relate in our systems.
- lives in: CRM · Company · parent company association
- owner: [TO CONFIRM]
- related: Active customer
- status: to-confirm
- source: kit example
