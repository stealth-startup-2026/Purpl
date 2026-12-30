# b2: sending enquiries from the site

The page sends enquiries itself wherever the server has a key. Without one, the button opens the visitor's own email app, as before. One thing is left: the key on Vercel.

## What exists

| File | Job |
| --- | --- |
| `app/api/enquiry/route.ts` | GET says `{ configured }`. POST sends one enquiry. |
| `lib/enquiry/handle.ts` | The checks a POST goes through, in order. |
| `lib/enquiry/schema.ts` | Checks and tidies the answers on the server. |
| `lib/enquiry/message.ts` | The email purpl gets. Same words as the page. Reply goes to the visitor. |
| `lib/enquiry/providers/` | Resend, a plain webhook, and the choice between them. |
| `lib/enquiry/wire.ts` | What the page and the route agree on. |
| `components/enquiry/b2/send.ts` | The page's side: `isConfigured()` and `sendEnquiry()`. |

Tests: `node --test lib/enquiry/enquiry.test.mjs` (Node 23.5 or later, no network).

The server reads the choices, limits and wording from `components/enquiry/b2/sentence.ts`. If that file moves out of the lab, update the imports in `lib/enquiry/`.

## Switch it on with Resend

1. On Vercel, open the purpl site project, then Settings, Environment Variables.
2. Add `ENQUIRY_API_KEY` with the Resend key. A send-only key is enough. `RESEND_API_KEY`, the name helm uses, works too.
3. Tick Preview first, and Production when the test below has worked.
4. Redeploy. Vercel only gives new variables to new deployments.

That is the only variable needed. These have defaults:

| Name | Default |
| --- | --- |
| `ENQUIRY_PROVIDER` | `resend`, when there is a key |
| `ENQUIRY_FROM` | `purpl enquiry <enquiry@purpl.au>` |
| `ENQUIRY_TO` | `contact@purpl.au` (one address only) |

- `ENQUIRY_FROM` must be on a domain Resend has verified. We were told purpl.au is verified on the team's account. Check that it says "verified" under Domains in Resend, and that the key is allowed to send from it.
- The free plan sends 100 emails a day and 3,000 a month, shared with the other apps on the account. Received emails count too. The day resets at midnight UTC. Over the limit Resend refuses the email, and the page falls back to the visitor's email app.
- A separate key for this site is safer than sharing helm's: it can be turned off without breaking helm.

## Or with a webhook

Set `ENQUIRY_PROVIDER=webhook` and `ENQUIRY_WEBHOOK_URL` to an https address, then redeploy. Nothing else is needed.

- **Formspree, Zapier, Make, our own apps:** receive JSON with `id`, `name`, `email`, `subject`, `message`, `what`, `who`, `hard_part`. Formspree uses `email` as reply-to. Its docs did not say whether it takes JSON from a server, so test it first.
- **Slack:** a `hooks.slack.com` address gets one message instead.
- Treat the address as a secret. Anyone who has it can post to it.

## Postmark and SendGrid

Not built, because the service turned out to be Resend. Each would be one small file like `providers/resend.ts` and a line in `providers/index.ts`.

## Test it on a preview

1. Set `ENQUIRY_TO` to your own address for Preview, so a test does not land in the shared inbox. Redeploy.
2. Open `/api/enquiry` on the preview. It should say `{"configured":true}`. If not, the function log names the variable that is wrong, never its value.
3. Send one enquiry from it. Check that it arrives, is not in spam, and that Reply goes to the address you typed.
4. Break the key on Preview, redeploy, press send. The page should offer the email app.

A failed send shows in the function log as, for example, `[enquiry] resend api-error 403`. 401 or 403 means the key or the domain, 422 the from address or another field, 429 the limit.

## What the page should show

| Moment | Button | Band above it | Also there |
| --- | --- | --- | --- |
| Ready | send it | | address |
| Sending | sending | | address |
| Sent | sent | | address |
| Failed | email it | didn't send | copy, address |

With the title, "sent" leaves 3 visible words, against 10 today. "Sent" means Resend accepted it, not that it has reached the inbox.

## Wiring: done

- `/contact` is built already knowing whether the site can send, so the button is right from the first paint. On load it asks the server again, and that answer wins. If yes, the button says "send it", then "sending", then "sent". If not, or if it cannot ask, it is "email it" as before.
- If sending fails, the next press opens the email app straight away. The page then stays with email until it is reloaded, so nothing is sent twice by accident.
- While sending, the answers cannot be reopened and a second press does nothing. After "sent" the pencil opens them again, and another press sends a new enquiry.
- The little place plays its ending at the press, before the answer comes back, and stays that way if sending fails.

Tested on 30 Dec 2026 on the dev server: two real sends to Resend's test inbox (390x844 and 1440x900), both 200. Failures, a lost connection, a slow or missing answer, and keyboard only use a faked server: `node docs/enquiry/b2/work/proof.mjs send`. The proof never sends real email. Pictures are in `final/wire/`. Not tested: Vercel, and a real inbox.

## Spam protection

In place: at most 40 emails a day from each copy of the route, whoever asks (past that the page offers the email app), posts only from this site's own pages, a hidden field that must stay empty, at least 3 seconds since the first touch, 5 tries in 10 minutes per IP address, a 10 KB size cap, and one email per press even if it is retried. The IP limit is best effort: Vercel can run several copies of the route, and each counts for itself. None of this stops someone who writes a script for this form.

Could be added if spam gets through: a Cloudflare Turnstile check, a rate limit rule in Vercel's firewall, or a limit kept in a shared store.

## Privacy

- The five answers go from the page to our route on Vercel, then to Resend (or the webhook), then to the inbox. Resend keeps its own record of sent emails.
- The site stores no enquiries. Logs hold only the provider's name, a reason and a status code.
- IP addresses are held in memory for the limit, never written down, and are gone when that copy of the route stops.
