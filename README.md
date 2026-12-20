# ExpenseFlow: expense claims to Google Sheets with n8n

An employee fills in a bill. n8n checks it, stops duplicates, applies the approval limit and adds a row to Google Sheets. A manager gets an email only when a claim needs approval.

**Live demo: https://ambuj90.github.io/expenseflow-n8n-google-sheets/**

The demo runs the same rules in your browser, so you can try it without n8n. Choose "Same bill again" to see a duplicate being stopped.

![ExpenseFlow form and sheet](docs/og.png)

## What it does

| Step | What happens |
|---|---|
| Check the bill | Missing fields, future dates and wrong GST go back to the form |
| Find the same bill | "CC-2291" and "cc 2291" from the same shop count as one bill |
| Apply the limit | Travel ₹3,000, Meals ₹1,500, Hotel ₹5,000, Office supplies ₹2,000, Software ₹2,500 |
| Old bills | More than 60 days old: a manager must approve |
| Add the row | Saved in Google Sheets with its own Claim ID |
| Tell the manager | Email only for claims that need approval |

![The n8n workflow](docs/workflow-claims.png)

## Set it up

You need Node 20.6 or newer, n8n, and a Google account.

1. **Make the sheet.** Create a Google Sheet. Choose File, Import, and upload [`workflows/sheet-columns.csv`](workflows/sheet-columns.csv). Name the tab `Claims`.
2. **Import the workflow.** In n8n, open a new workflow, click the three dots, choose Import from file, and pick [`workflows/expense-claims.json`](workflows/expense-claims.json).
3. **Connect the sheet.** Open `Find same bill` and `Add row to sheet`. In both, choose your Google account, your spreadsheet and the `Claims` tab. After you choose the sheet, check that the column values in `Add row to sheet` are still filled in.
4. **Set the secret.** Open the `Webhook` node and create a Header Auth credential. Name: `x-expense-secret`. Value: a long random text. You can make one with `openssl rand -hex 32`. Then publish the workflow.
5. **Start the app.**

   ```bash
   git clone https://github.com/ambuj90/expenseflow-n8n-google-sheets
   cd expenseflow-n8n-google-sheets
   cp .env.example .env
   # open .env, paste the Production URL of the Webhook node and the same secret
   npm start
   ```

   Open http://localhost:3000. The badge at the top now says "Connected to n8n". There is nothing to install, the app uses no packages.
6. **Turn on the email (optional).** In `Email the manager`, choose your Gmail account, type the manager's address and activate the node.

No n8n yet? `npm run demo` opens the same demo on your computer.

### Microsoft Excel instead of Google Sheets

Replace the two Google Sheets nodes with the Microsoft Excel 365 node and keep the same column names. This needs a Microsoft 365 account and is not tested here. For a quick copy, use "Download for Excel" on the page.

## Ask the sheet with an AI Agent

[`workflows/ask-claims-agent.json`](workflows/ask-claims-agent.json) is a second workflow. Finance opens the chat in n8n and asks, for example, "How much did Sales claim this month, and what is still waiting?"

![The AI Agent workflow](docs/workflow-agent.png)

Import it, choose your sheet in `Read claims`, and add a Gemini API key in `Google Gemini`. Pick a model that is available to you. The agent can only read the sheet. It must use the calculator for sums and name the Claim IDs it counted, but AI can still be wrong, so check totals before you use them. The rows go to Google's Gemini API to answer a question, so ask your company before you use real data.

## How it is built

```
docs/             the page (also the GitHub Pages demo)
docs/rules.js     the expense policy, one file used everywhere
server.js         serves the page, passes claims to n8n, keeps the secret
workflows/        both n8n workflows and the sheet columns
scripts/          copies rules.js into the n8n workflow
test/             tests for the rules and the server
```

To change a limit, edit `docs/rules.js`, run `npm run build`, and import the workflow again. Run `npm test` after any change.

Choices worth knowing:

- **The secret never reaches the browser.** The page talks to `server.js`, and only the server talks to n8n.
- **n8n decides the status.** A changed form cannot send "Approved".
- **Text stays text.** A vendor called `=IMPORTXML(...)` is saved as words and does not run as a formula.
- **No false "saved".** The page says saved only after Google Sheets accepted the row.

## Before you use it at work

- There is no login. Put the app behind your company sign-in, and take the employee name from that sign-in.
- The duplicate check reads the sheet first and adds the row after. If the same bill is sent twice in the same second, both can get in. When that matters, use a database with a unique key and keep the sheet as a report.
- Give the sheet only to people who may see the claims.

## Tested

Both workflows were run on n8n 2.50.16 with a stand-in for the Google Sheets and Gemini services: save, duplicate, over the limit, wrong secret, a failing sheet, and six claims at the same moment. The Gmail node was not run.

## Licence

MIT. Copyright (c) 2026 Ambuj Sharma. The Hind font is under the SIL Open Font License.

Website: https://ambujsharma.com
YouTube (Hindi and English): https://www.youtube.com/@ambujsharma7642
