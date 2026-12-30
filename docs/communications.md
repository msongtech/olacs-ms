# Communications provider contract

The browser module deliberately keeps provider secrets out of school settings. It
calls a Firebase callable named `sendSchoolCommunication` only when
`APP_FEATURE_FLAGS.commsCloudFunctions` is enabled. Deploy the callable and set that
flag before `services/firebase.js` loads to enable provider delivery.

## Callable request

```js
{
  channel: 'whatsapp' | 'sms' | 'email',
  audience: 'parents' | 'users',
  subject: string,                 // supplied for email
  message: string,
  schoolName: string,
  sender: { ... },                // non-secret platform settings from the admin UI
  recipients: [{ id, name, phone, email }]
}
```

The function must independently verify Firebase authentication and the caller's
admin role, enforce recipient and message limits, and load provider credentials from
server-side secrets. It must use the configured official WhatsApp number, map the
school's assigned phone number to the approved SMS sender, and send email through
the selected mail service. Never accept credentials from the callable request.

Return an explicit confirmation such as:

```js
{ success: true, status: 'sent', sentCount: 12, failedCount: 0, message: '12 messages sent.' }
```

The client records `sent` only after this confirmation. A one-recipient device draft
is recorded as `draft_opened`, since the user still has to send it from WhatsApp,
their SMS app, or their email client. Multi-recipient sends require the server
function.

## Firestore rules

Deploy `sms/firestore.rules` with the app. Staff rooms are stored in
`comms_rooms/{roomId}` and their messages in a `messages` subcollection. Rules limit
room reads and writes to signed-in active staff who are listed as members.
