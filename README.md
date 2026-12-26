# Grove

A mobile monthly budget planner built with HTML, JavaScript and Tailwind CSS v4. All assets are local. The example data is fictional. No account, server database, analytics or bank connection is required.

## Publish to GitHub Pages

1. Unzip the download. Upload the extracted files and the entire `assets` folder to a GitHub repository. Keep `index.html` at the top level of the published folder. If you already have a site, add a new subfolder such as `grove/` inside its publishing directory.
2. For a new site, open **Settings → Pages** in that repository. Under **Build and deployment**, select **Deploy from a branch**, select **main** and **/(root)**, then **Save**. Use your actual branch and publishing directory if different.
3. Open the HTTPS website link that GitHub Pages provides. For an existing site with a subfolder, append `grove/` to its URL. Bookmark the page on your phone or use **Add to Home Screen**. Use that same browser or home screen shortcut for future visits.
4. Select **Import** to replace the sample with your own transactions, or select **Sample data → Start fresh** for manual entry.

**Keep bank exports and backups off GitHub.** Only publish the files from the app ZIP. Your data stays in localStorage in the browser where you enter it. Data is unencrypted, and any script on the same origin can potentially access it. Use a trusted, dedicated origin if other projects on your Pages domain run third-party code. Avoid shared devices and private browsing.

## Use the monthly budget

- The arrows change months. Select the month name to jump to a saved month or another date. Each month has its own income plan, limits and transactions.
- **Import** reads a bank CSV or XLSX under 10 MB on your device. A full-year file works. Pick one month, review the signed amounts and inferred categories, and confirm. Only selected rows are saved. Blank or invalid entries and zero amounts are skipped. Unselected months and bank balances are not stored.
- The expected columns are **Posting Date**, **Description**, **Amount** and optionally **Type** or **Category**. The importer also recognizes Date, Transaction Date or Post Date and separate Debit and Credit columns. Use US dates or YYYY-MM-DD, USD, negative charges and positive deposits. For unusual formats, export a CSV using these headers. Encrypted workbooks, old XLS, nonstandard dates and formula-only cells without saved values are unsupported.
- The previous 2027 budget workbook offers two separate imports. Pick a transaction month from its Transactions sheet or use **Review budget plan** to apply the Budget sheet's limits to the month you choose. Imports combine related categories. Review your plan after importing. The template uses monthly average income, so adjust it for two- or three-paycheck months.
- Importing a file again compares the posting date, normalized description and signed amount. Grove unchecks matching occurrences, including those edited after import. Check duplicates if two accounts had identical transactions. The app cannot tell two accounts apart.
- Transfers stay separate from spending and income. If importing both credit card purchases and checking activity, label both sides of the card payoff as transfers. Record refunds against the original category and review one-time income, cash, savings, and peer payments. To count savings as an allocation, classify the outgoing transfer under Emergency fund and leave the incoming side as a transfer.
- In **Budget**, enter your expected take-home income and choose **Assign money**. Set limits for essentials, bills, debt, giving, spending and savings. The plus next to an amount adds the remaining unassigned dollars to it. Aim for zero left to budget. This is a planning number, separate from cash in your bank.
- Tap a category to edit it, or **Copy plan** to reuse limits in another month. Click a transaction to correct or remove it. **Transactions** shows income, spending, transfers and net cash flow.
- **Goals** tracks your emergency fund and debt balances across months. Enter the latest balances yourself. The snowball shows suggested non-mortgage payments in order of smallest balance after minimums. It does not calculate interest, initiate payments or change the monthly plan.

## Back up and move data

**Settings → Download backup** exports every month and goal to a private JSON file. Transfer it securely to your other device and use **Settings → Restore a backup** there. Restore replaces all Grove data at that location. Save a backup before clearing browser data, changing sites, changing browsers or replacing data. There is no automatic cloud sync. Opening the site from a home screen shortcut may use a separate storage area.

## Customize

The published site uses compiled `style.css`. Edit that file directly for a quick change. To rebuild from `tailwind.css`, use Node and npm in a local development copy.

```sh
npm install --no-save tailwindcss@4.3.5 @tailwindcss/cli@4.3.5
npx @tailwindcss/cli -i tailwind.css -o style.css --minify
```

Only upload the original static app files and any intentional edits. Keep node_modules private. The separate Playground HTML contains the browser version of Tailwind v4 and embedded local assets. Use the ZIP version for production. The Playground file uses script hashes, so edit the source files from the ZIP for JavaScript changes.

The budgeting ideas draw on Ramsey Solutions’ [zero-based budgeting](https://www.ramseysolutions.com/budgeting/how-to-make-a-zero-based-budget), [Baby Steps](https://www.ramseysolutions.com/dave-ramsey-7-baby-steps) and [debt snowball](https://www.ramseysolutions.com/debt/how-the-debt-snowball-method-works). Grove is independent and unaffiliated. See LICENSES.txt for Tailwind CSS, DM Sans, Lucide and fflate licenses.
