# WhatsApp automation setup

## Operator setup

WhatsApp automation is disabled by default. Live use requires a Meta WhatsApp Business Platform account, a Cloud API phone, approved templates and a public HTTPS callback. The first connection flow uses credentials provisioned by the operator. All shops must use the platform Meta app whose secret verifies callbacks.

1. Create the Meta app with WhatsApp access. Provision the shop's business account and Cloud API number. Grant the production token whatsapp_business_management for connection checks and whatsapp_business_messaging for sending, with the shop's assets assigned.
2. Set APP_WHATSAPP_ENABLED=true, APP_WHATSAPP_APP_SECRET, APP_WHATSAPP_VERIFY_TOKEN and APP_WHATSAPP_ENCRYPTION_KEY in the private API environment. Generate a random verification token and a 32-byte encryption key encoded as Base64. Keep these out of Git and the browser environment. Preserve the encryption key with database backups. Changing it requires reconnecting shops.
3. Set APP_WHATSAPP_GRAPH_VERSION to the supported Graph version for the app. The default is v26.0. Set WEB_ORIGIN to the public HTTPS shop origin for tracking links. Restart the API.
4. Configure the Meta callback to https://YOUR_HOST/api/v1/public/whatsapp/webhook using the verification token above. Subscribe to messages and subscribe the platform app to each connected WhatsApp business account. Callback signatures use the platform app secret.
5. Create and obtain approval for the templates below in the same language. The first integration supports one BODY component with positional variables. Omit headers, footers and buttons. Use the exact approved language code, such as en or fr.
6. As owner open **WhatsApp → Set up connection**. Enter the account ID, phone ID, template names, language and token. **Verify and connect** checks the account's phone and approved template categories and variables. Both automations start off.
7. Enable **Order confirmation** and/or **Customer follow-up**. Verify real delivery to a test phone before wider use. Check charges in Meta.

Meta controls template approval and categorization. [Meta template fundamentals](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview)

## Template contracts

The order template uses category UTILITY and exactly five body variables in this order.

| Variable | Value                                                  |
| -------- | ------------------------------------------------------ |
| {{1}}    | Shop name                                              |
| {{2}}    | Order reference                                        |
| {{3}}    | Quantity and product summary, capped at 500 characters |
| {{4}}    | Original total including delivery, in XAF              |
| {{5}}    | Read-only order status URL                             |

Example wording for review is “Your order with {{1}} has been received. Reference {{2}}. Items {{3}}. Total {{4}}. Track progress at {{5}}.” Receiving an order does not establish verified payment.

The follow-up template uses category MARKETING and two body variables. {{1}} is the customer name and {{2}} is the shop name. Example wording is “Hi {{1}}, this is {{2}}. How did your last purchase work out? Reply STOP to stop follow-up messages.”

Customers must opt in and opt-outs must be respected. Business-initiated sending uses approved templates. [WhatsApp messaging policy](https://business.whatsapp.com/policy)

## Owner and customer experience

The WhatsApp page shows the connected number, two automation switches and paged history. Customers request an order summary from the payment screen. This authorizes one order message separately from marketing. Repeated requests queue that order once.

Follow-ups use **Customers → Follow-up settings**. Only opted-in, unambiguous contacts with qualifying purchases become eligible. Scheduling happens from 09:00 to 17:59 in Africa/Douala. Dispatch checks consent, the last purchase, prior contact/dismissal and the automation switch again. A new manual contact or opt-out suppresses pending follow-ups. Each number has a shop-specific cooldown.

One message is processed per poll, every 15 seconds by default. Up to 100 follow-up candidates can be created per poll. Measure provider limits and queue latency before increasing pilot throughput.

## Delivery and recovery

History distinguishes Scheduled, Sending, Sent, Delivered, Read, Failed, Check delivery and Cancelled. Provider acceptance initially shows Sent. Signed callbacks reconcile later delivery. Delivery/read callbacks record an automatic follow-up contact once for reporting.

Explicit provider request failures can be retried from history. Timeouts and interrupted responses show **Check delivery** and receive no automatic retry. Check the Meta conversation before contacting the recipient again. A signed callback can reconcile the result through the message's callback identifier.

Pausing an automation cancels its queued jobs. Disconnect removes the encrypted access token and cancels queued jobs. Messages already accepted by Meta can still arrive. STOP, UNSUBSCRIBE, ARRET and ARRÊT replies withdraw marketing consent and cancel queued follow-ups for that number in the shop. Other replies remain in the shop's WhatsApp conversation.

Callbacks require HMAC-SHA256 verification and are scoped by the connected phone. Older events cannot downgrade delivered/read progress. Inbound opt-outs are deduplicated by provider message ID. History exposes no access tokens or private checkout links.

## External acceptance

Live connection, template approval, number compatibility, billing, callback subscriptions, actual delivery and customer replies require a configured Meta environment. Local integration tests simulate the provider. Record external acceptance separately once the credentials and public host are available.
