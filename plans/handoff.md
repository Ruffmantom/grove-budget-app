# Grove handoff — Paycheck & overtime planner

## What to build

Add a dedicated **Paycheck** page to Grove and a compact link to it on **Budget** and **Overview**. The user’s regular take-home pay often falls short of monthly payments. Answer this question as soon as the user opens the budget or updates a shift.

> How much extra time should I work, on which days, for the money to arrive before my bills are due?

Lead with **extra hours to work**. Show how many of those hours will actually earn the overtime rate. Explain any part of the shortfall that cannot be fixed by working more before the next payday.

### Example of the finished result

> **Work 11 more hours by Sunday, May 16**  
> Your May 19 check is projected at $1,800 take-home. You need $2,100.  
> With 8 hours of PTO this week, the next 8 extra hours pay $30/hour. The final 3 pay $45/hour. Estimated additional take-home is $300.  
> **Suggested shifts** · Thu May 13 +3h, Fri May 14 +4h, Sat May 15 +4h  
> **Try different hours** · **Add to schedule** · **Log time**

These are fictional test figures. Never publish personal rates, dates, timecards, balances or bank records with the app. The existing budget’s average paycheck may already include OT. Do not use it as base pay or infer hourly pay from deposits.

## Experience on a phone

1. **From the budget** show a live summary such as “$300 short this month · 11 extra hours by May 16” with a link that keeps the selected month. If there is an earlier uncovered payment, lead with its amount and date. For missing inputs, show the next setup action. Preserve Grove’s existing “Left to budget” number and meaning.
2. **At the top of Paycheck** show the next deposit date, pay period, last eligible work date, current projected net, target net, remaining gap and recommendation. Show “Next check is locked” when appropriate and identify the next check the user can still change. Include a selector for other checks and the full month.
3. **Timecard** shows a row per local calendar date grouped by employer workweek, with subtotals for actual work, scheduled work left, PTO, paid holiday, straight-time work and qualifying OT. Provide quick actions for a normal shift, paid leave, partial shift and extra work. Let the user edit or remove any entry. Include “Worked so far” and “Projected by cutoff” separately.
4. **Try a shift** lets the user adjust extra time on specific days. Recalculate pay, the gap and the proposed schedule immediately. Preview only until accepted. Accepting adds planned work once. Logging it later replaces the corresponding plan. A planned shift must never appear as completed work.
5. **Show the math** expands the pay breakdown and a dated list of funds, bills and running balances. Link affected categories to Budget. When covered, show the cushion and “0 additional hours needed.” Never show a reassuring zero for an incomplete or unreachable plan.

## Setup once, update each shift

| Input | Required behavior |
|---|---|
| Pay rates | Ask for regular hourly wage and the **full** OT hourly wage, with a multiplier alternative. Preview the resulting rate. Allow a 1.5× suggestion, editable before confirmation. |
| Payroll calendar | Offer biweekly as an editable starting point. Ask for one confirmed period start and end, associated deposit date, earnings cutoff and employer workweek start. Generate subsequent periods from that anchor. Support weekly and manual dates, including holiday changes. Keep payday separate from the last day work can affect that check. |
| OT rules | Offer a configurable weekly threshold, initially 40 hours, and independent “PTO counts toward OT” and “Paid holidays count toward OT” switches, both off initially. Ask the user to confirm the employer’s rule. Support a per-pay-period threshold if explicitly chosen. Never silently pool weeks. |
| Schedule | Ask for regular shift days and lengths, available extra time per day, unavailable days and scheduling increment, initially 15 minutes. Allow a per-date override. Never assume an unlimited shift or that a day off is available. |
| Take-home estimate | Ask for the share of gross retained after percentage deductions and any fixed deductions per check. Offer calibration from a representative paystub. Allow a separate estimated retention rate on additional earnings. Never assume a tax bracket or treat gross as spendable cash. |
| Funds and payment dates | Ask for spendable opening cash as of the start of the selected month, an optional minimum cushion, and dated obligations that must clear before month-end. Require an explicit zero for no opening cash. Do not automatically spend the emergency fund. |

If the user has only a running total, accept **worked hours through a date, by workweek**. Show which dates the total covers and exclude individual worked entries already covered. Log paid leave separately. For a partial day, keep the remaining planned hours separate. A single two-week total cannot determine weekly OT. Ask for the split before recommending hours.

Use hours and minutes in the UI, integer minutes internally and integer cents for money. Present local dates as calendar dates. Refresh “today” when a phone resumes or crosses midnight. Avoid UTC shifts and daylight-saving errors.

## Calculate the paycheck

Use the same pure calculation for actuals, the baseline forecast and every what-if scenario. The baseline includes work already done, confirmed remaining shifts and paid leave. Exclude unaccepted suggestions. Flag past shifts still marked planned for confirmation.

For each qualifying window, let `W` be worked minutes including the applicable planned work, `P` paid PTO minutes, `H` paid holiday minutes and `T` threshold minutes. A normal eight-hour shift changed to eight hours PTO should have zero remaining work. On a partial day, allow e.g. four worked plus four PTO. A paid holiday and an actual shift may coexist only when both are explicitly entered.

```text
eligible        = W + (countPTO ? P : 0) + (countHoliday ? H : 0)
otWork          = min(W, max(0, eligible - T))
straightWork    = W - otWork
grossCents      = round(((straightWork + P + H) * regularRateCents
                         + otWork * fullOtRateCents) / 60)
```

Assume paid leave is paid at the regular rate unless configured otherwise. A paid holiday off and a premium for working a holiday are different. For unsupported premiums or employer rules, allow a manual gross adjustment or confirmed net override and label the limitation. Do not count a premium twice. The simple formula is a planning assumption to check against paystubs.

**PTO replaces work.** With 32 worked hours and 8 PTO hours, the employee has 40 paid hours and no OT under the starting rule. Eight additional hours reach 40 worked and 48 paid, still with no OT. Hour 41 worked earns the OT rate. If the employee already worked 40 hours plus 8 PTO, the next worked hour is OT. Never subtract leave from worked hours a second time.

Determine OT over complete workweeks even across month or pay-period boundaries. Attribute qualifying work chronologically to its earning dates and include only the earnings assigned to the check. For a split week, carry in earlier eligible minutes. Recalculate both affected checks if an edit changes where the threshold is reached. Use the **deposit date** to place money in the monthly forecast.

```text
baseNet = max(0, round(checkGross * retainedFraction) - fixedDeductions)
extraNet = scenarioNet - baseNet
```

Compute the scenario with the same net formula, charging fixed deductions only once per check. If a marginal retention override is enabled, apply it only to the gross increase over the unchanged baseline. Keep the baseline stable when suggested shifts are accepted. A simple implementation uses the regular schedule without extra shifts as the reference and stores extra shifts separately. If calibrating from a paystub, use `(net + knownFixed) / gross`. If using `net / gross`, leave fixed deductions at zero. Show the inputs and flag implausible values. Mark take-home as estimated. A manual net override locks that check until the override is removed.

## Derive what the budget needs

**Use the live Grove month.** Recalculate after edits, imports, transaction deletion, month changes, schedule changes and payday reconciliation. Never add planned income (`m.income`) to actual deposits or payroll forecasts.

- Default to **Full budget**. For each category use its current net spend from `stats(m).used`. Include the greater of its planned limit and actual spending plus still-unpaid commitments. Keep overspending visible. Include savings and giving if budgeted. Offer **Required payments** with user-selected categories and obligations. In either mode, every actual expense still reduces cash.
- Let the user enter one or more dated payments within a category, such as rent, loan minimums and utilities. They consume that category’s allowance. Link an actual payment by transaction ID or mark the outstanding portion manually. Reduce unpaid amounts on partial payments. Never count the same bill both as an expense and as unpaid. Put any remaining undated allowance at month-end and label it “Date unknown.” Clearly state that earlier coverage cannot be confirmed without dates.
- Include all posted activity exactly once with Grove’s signed cash convention. Treat net transfers as cash changes, separate from income and spending. Count confirmed other future receipts only on their available dates. Suggest a match between a payroll deposit and an estimated check. Require confirmation, then replace that forecast with the actual deposit. A manual “received” entry must also reconcile once. Flag ambiguous or overdue deposits before relying on them.

For the selected month, calculate the following in cents. A negative category balance from a refund increases remaining allowance under this convention.

```text
cashSoFar = openingCash + postedIncome + postedNetTransfers - postedNetSpend
remaining[c] = max(0, includedLimit[c] - used[c], unpaidCommitments[c])
futureFunds = unmatchedProjectedNetChecks + confirmedOtherFutureInflows
monthGap = max(0, sum(remaining) + cushion - cashSoFar - futureFunds)
```

An excluded category has zero future reserve except for explicitly included commitments. Keep its posted activity in cash. Distinguish zero from an unset budget. Use only posted entries through the selected as-of date for actuals. Reconcile future-dated transactions with scheduled events before adding either. Opening cash is a month-start balance, never today’s balance plus the month’s receipts again.

**Check timing separately.** Starting with cash so far, walk forward through scheduled cash events, including each deposit and payment, to month-end. Use a conservative bills-first order on the same day unless availability is confirmed. Compare each running balance with the cushion. Display the first uncovered date, largest deficit and month-end gap. A positive month-end balance can hide an earlier missed payment. Provide a separate first-next-month preview when the upcoming payday crosses months. Never use a later paycheck to fix an earlier deficit.

## Turn the gap into a work plan

1. Count the regular shifts and extra work already scheduled for all upcoming checks. Include their forecast net once. For each deadline, find the **cumulative** remaining deficit after earlier suggestions. Do not sum deficits from successive dates.
2. Show what the **next changeable check** needs to contribute. Its target equals baseline net plus the additional net required from that check. Prioritize payments before the following available payday. Also show how much of the month-end gap could be handled on that check alone and how much can wait for later checks.
3. Search available dates from today through their confirmed cutoffs. Only use shifts whose earnings will be deposited by the relevant deadline. Exclude locked periods, unavailable time and hours already scheduled. Keep remaining daily capacity and optional weekly limits enforceable.
4. Minimize **additional worked minutes** at the user’s scheduling increment. Reprice the entire relevant week and check for every candidate. The formula `gap / OT rate` is wrong when some hours pay straight time or deductions apply. One approach is to enumerate feasible extra-minute totals per workweek, retain the best net outcomes by payday, then combine them across weeks while enforcing earlier deadlines. Include partial straight-time portions and full OT portions. A greedy choice by the next 15 minutes can miss an advantageous threshold crossing.
5. Prefer an equally short plan that pays sooner, then fewer shifts. Display proposed dates, extra time per date, weekly hours before and after, straight/OT split, net gain, revised check and remaining gap. Show how much qualifying work remains before OT starts. Round **up** to a workable increment and recheck coverage using rounded net cents.
6. If no feasible plan covers everything, show the best feasible schedule, maximum estimated extra net and **uncovered amount with deadline**. For a locked check, say which future payday extra work affects. Continue solving later deadlines and preserve any earlier warning. Do not imply extra shifts are guaranteed or approved.

## Grove integration

The existing project is static HTML, plain JavaScript, Tailwind v4 and localStorage. Work in the folder containing `index.html`, `core.js`, `app.js` and `import.js`.

- Add a full-page `#paycheck` view using the existing app shell. Handle direct links, reload, back/forward and tab changes. A hash keeps the pathname-based `storeKey` identical on GitHub Pages. A separate HTML pathname would silently create a different data store.
- In `core.js`, extend `nav`, `render()`, `overview()` and `budget()`. Add contextual time-entry actions to the page. Use one shared forecast function for every summary. Preserve `stats(m).left` for zero-based allocation. The paycheck forecast must never mutate planned income or create transactions without confirmation.
- Put calculation and date functions in `payroll.js`, UI and interactions in `paycheck.js`. Load both locally after `core.js` and before the final `render()` in `app.js`. Reuse the existing delegated actions, dialogs, `esc()`, `usd()`, `uid()` and `commit()`. Do not rerender away input focus on each keystroke.
- Store one optional, versioned `db.payroll` object containing settings, dated rate changes, schedule, daily entries, check overrides, deposit links and month-specific funding inputs. Key periods by stable IDs, time entries by work date, funding assumptions by month and bill links by category and transaction IDs. Keep actual hours independent of the month currently displayed. Historical checks retain the rates and rules in effect when worked.
- Extend `fresh()`, `sample()`, `validate()`, backup and restore. Accept older version-1 data with missing payroll fields. Keep the current storage key and conflict handling. Copying a budget must not copy worked hours, received checks or paid flags. Clearing a month removes its funding inputs and invalid links while protecting timecards for overlapping pay periods. Reset clears all payroll data. Flag broken links after edits. Ensure failed saves remain visible.
- Add both script paths to `@source` in `tailwind.css`, rebuild `style.css` as documented in `README.md`, and include local icons in `assets/icons.js`. Replace the current 24% mobile tab width with five equal columns. Test small screens, readable labels, numeric keyboards, touch targets, keyboard focus and screen-reader status announcements.
- Maintain the local-only privacy model and current content security policy. Document the new backup contents. Ship the updated static site ZIP and setup notes. Keep test fixtures and this handoff out of the public site. If refreshing the single-file Playground edition, include both scripts, CSS sources and updated script hashes.

## Acceptance tests

Use synthetic data and deterministic dates. Assert cents and minutes in calculation tests. Exercise the user flows on a phone-sized viewport.

**Reference case.** As of Wednesday, May 12, 2027, the May 3–16 period pays May 19. Weeks start Monday. Regular pay is $30/hour, OT $45/hour after 40 worked hours, retention 80%, fixed deduction $120, increment 15 minutes. Week one has 40 worked hours. Week two has 16 worked, 8 PTO and 16 remaining scheduled work hours. Extra capacity is 3 hours Thursday, 4 Friday and 4 Saturday. Opening cash is $200, the earlier posted paycheck is $1,700, spending so far is $1,500 within a $4,000 plan, and the remaining $2,500 is due May 20. No other money or cushion.

- Baseline gross is $2,400 and net is $1,800. Cash so far is $400. The $300 shortfall requires **11 additional hours**, 8 straight and 3 OT. Gross rises to $2,775 and net to $2,100. The revised plan covers May 20 exactly. At 10h 45m the gap is still $9.
- Accept the three shifts. The page now shows zero **additional** hours needed and keeps 11 scheduled. Log them as worked. The forecast stays unchanged. Match a $2,100 posted deposit. The forecast disappears from future cash and the deposit counts once.

| Change one condition | Expected outcome |
|---|---|
| Replace PTO with 8 paid holiday hours | Same result with holiday credit off. Turning credit on makes all extra work OT and requires 8h 30m for $306 net gain. |
| Move the remaining $2,500 payment to May 18 | Show a $2,100 timing shortfall. The May 19 check arrives too late even if the month balances. |
| Cap available extra work at 6 hours | All six pay straight time. Additional net is $144 and $156 remains uncovered. |
| Work 45 hours in week one and 35 in week two | Weekly mode yields 5 OT hours. An explicitly selected 80-hour period rule yields zero. |
| Already worked 40 hours plus 8 PTO | The next worked hour pays the full OT rate under the default rule. |
| Work is past cutoff, or paid next month | Exclude those hours from the earlier check and month. Identify the actual deposit date. |
| A $100 category has $130 spent and $25 still unpaid | Reserve $25 more. The $130 already reduced cash. |
| A $60 transfer leaves checking | Cash falls by $60. Neither earned income nor category spending changes. |
| No pay rule, take-home estimate, time split or budget | Request the missing input. Do not fabricate a precise OT target. |

Also test a three-paycheck month, a cross-month workweek, two partially paid bills, an edited deposit, payroll settings restored from backup, older backups without payroll, and importing the same statement twice. Verify the Budget summary and Paycheck page always agree after reload. The feature is done when a user can log a shift from their phone and immediately see **what work remains, what it pays and whether it arrives in time**.
