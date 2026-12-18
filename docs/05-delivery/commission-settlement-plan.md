# Commission settlement and receipt confirmation

## Rules

The owner chooses on-request, daily, weekly or monthly settlement in Agent commissions. Existing shops start on request because no deadline was previously agreed. Dates use Africa/Douala. Weekly dates use ISO weekdays; monthly days 29–31 clamp to the last day of a shorter month. A commission becoming payable on a scheduled day is due that day, through the end of the day. It becomes overdue on the next local day. Future schedules do not delay the ability to pay immediately.

A commission gets its first payable timestamp and payment deadline when it qualifies, including physical shop sales. Deadlines already assigned never move. Enabling a schedule assigns the next date from today to currently payable, undated commissions, without retroactive overdue claims. Later settings changes affect newly payable or undated commissions. Disputes and reversals are shown separately from collectible payable balances. Resolving a dispute keeps any original deadline.

Owners see payable and overdue balances and earliest due dates per agent. Agents see the same obligations grouped by business and dates on their commission entries. Batch payments prioritize the earliest due commissions. A partial balance payout selects whole commission entries; splitting a single commission across payments remains unsupported.

An original external payout receipt remains the owner's assertion that a transfer was made. It starts as awaiting agent confirmation. Only its agent can confirm receiving the full recorded amount or report a discrepancy with a reason. Responses are separately versioned, timestamped and audited; retrying the same request cannot duplicate them. A confirmed receipt can later be disputed, and a disputed receipt can later be confirmed. Confirmation does not resolve a commission dispute or change recorded amounts. A receipt discrepancy opens disputes on its allocated commissions in the existing ledger. An operator reconciles these through the existing administrative workflow.

Owners receive in-app confirmation/discrepancy notifications linked to the payout history. Managers, staff and other agents cannot administer settlement settings or respond on another agent's behalf. Existing payout dates, transfer references, allocations, refunds and paid amounts are preserved.

## Delivery and validation

1. Add persistence, deadline calculation, protected settings and response/history endpoints.
2. Integrate clear owner settings, due balances, agent business summaries and receipt actions in English and French.
3. Update operating, technical and manual-test guides.
4. Run backend, frontend, browser, workload, restore, formatting and documentation regression. Test calendar boundaries, existing deadlines, partial balance payouts, refunds, disputes, stale writes and duplicate/concurrent confirmation requests.

## Delivered checkpoint

The endpoints, owner settings, agent summaries, receipt actions, notification links and full-width receipt history are implemented. CS01–CS20 extend the manual guide. Local regression passed 145 backend tests, 44 frontend tests, eight browser journeys, the 32-order workload and database recovery. See the [recorded evidence and remaining gates](pilot-readiness.md#18-december-2026-commission-settlement-checkpoint). Owner manual acceptance remains pending.
