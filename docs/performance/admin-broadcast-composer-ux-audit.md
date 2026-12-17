# Admin broadcast composer UX and scheduling audit

## Scope
This change is limited to the admin broadcast composer UI and its route-local stylesheet. It does not change the broadcast RPC contract, permissions, recipient selection rules, campaign limits, marketing-consent rules, push delivery, or database behavior.

## Findings
- Audience targeting, message content, destination, schedule, preview, and confirmation were presented as one long sequence without task-level grouping.
- The datetime-local field accepted a past value at the UI layer, and the composer did not explain why that schedule could not be used.
- A scheduled notification preview was labeled "now", which could mislead the operator.
- The audience preview showed recipient totals but did not restate the selected audience filters.

## Changes
- Group the form into four sections: audience and targeting; message content; destination and scheduling; preview and confirmation.
- Set the datetime-local minimum to the current local minute, display an inline accessible error for invalid or past times, invalidate the previous audience preview when the schedule changes, and re-check the timestamp at both preview and submit time.
- Display the scheduled local date/time in the notification preview instead of always labeling it "now".
- Show the audience, area, optional category, and message purpose alongside the calculated people/recipient/device totals.
- Keep the existing confirmation dialog and send button guard requiring a non-zero recipient preview.
- Move the new styles into `broadcast-admin.css`, imported by the lazy-loaded `BroadcastAdmin` module. The shared stylesheet is not expanded by this feature.

## Preserved behavior
- Existing admin permissions and permission-management controls.
- Existing general/marketing purpose, audience, area, category, and specific-target rules.
- Existing target lookup and cancellation behavior.
- Existing payload fields and `window.nargisBroadcast` RPC call.
- Existing image validation/upload behavior, destination hashes, sound preference, send confirmation, history, and delivery statistics.
- No campaign was previewed, scheduled, or sent during this code change.

## Verification limits
- Static source checks only; no test suite, build, browser profiling, visual regression, screen-reader, or live RPC checks were run, per instruction.
- No database, production data, environment variables, secrets, Cloudflare settings, merge, or deployment changes.
- The date validation is a user-interface guard. Server-side validation remains necessary for enforcement and was not changed here.
