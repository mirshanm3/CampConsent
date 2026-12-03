# FSA Camp Consent

Parents scan a QR code, fill in one short form, sign and submit. A signed PDF is emailed to FSA's dedicated inbox and to the parent.

- `index.html` — the form (hosted by GitHub Pages). Everything runs in the parent's browser; nothing is stored on GitHub.
- `apps-script/Code.gs` — a small Google Apps Script that receives each submission, builds the PDF and sends the two emails.
- `qr-poster.png`, `qr.png` — the QR code (links to https://mirshanm3.github.io/CampConsent/).

## Setup (about 15 minutes, once)

### 1. Create the mail endpoint (Google Apps Script)
Use a dedicated FSA Google account (the emails are sent from it).
1. Go to **script.google.com** > **New project**, name it "FSA Camp Consent Mail".
2. Replace the contents of `Code.gs` with `apps-script/Code.gs` from this repo.
3. Change `FSA_EMAIL` at the top to FSA's dedicated inbox. Check `ACTIVE_UNTIL` (the date the form stops accepting submissions).
4. **Deploy > New deployment > Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and **authorise** (Advanced > Go to project (unsafe) is normal for your own script).
5. Copy the **Web app URL** (ends in `/exec`).

### 2. Connect the form to it
1. In this repo open `index.html` and click the pencil (edit).
2. Find `ENDPOINT: "",` (near line 245) and paste the URL between the quotes. Optionally add FSA's WhatsApp number to `FSA_WHATSAPP`.
3. Commit the change.

### 3. Turn on GitHub Pages
Repo **Settings > Pages > Build and deployment > Source: Deploy from a branch > `main` / `(root)` > Save.** After a minute the form is live at https://mirshanm3.github.io/CampConsent/. (Pages on a private repo needs a paid GitHub plan; a public repo is fine because it holds no personal data.)

### 4. Test, then print the QR
Open the page on a phone, submit a test with your own email, and check that FSA's inbox and yours both get the PDF. Then print `qr-poster.png`.

## If emailing ever fails
The parent sees a clear message, and the page offers **Send on WhatsApp / Download PDF** so the signed PDF can still reach FSA by hand.

## Changing the form later
Edit `index.html` in GitHub and commit. If the Apps Script changes, use **Deploy > Manage deployments > edit > New version** so the URL stays the same. If you change the camp name, venue or dates, also change them in `apps-script/Code.gs` (`CAMP`) and in `index.html`.

## Limits and care
- Google caps emails per day: about 100 recipients on a free Gmail account, about 1,500 on Workspace. Each submission sends two. 17 families with two parents each is about 70, so use a Workspace account if you expect tests or resubmissions.
- The form cannot prove who is submitting. Match each PDF to the registered parents by name and email.
- The emails and the Drive folder hold children's health information. Keep the sending account and the inbox private.
- The emailed PDF is built by Google from the typed answers. Names in non-Latin scripts (for example Dhivehi) may not print in that PDF; the parent's own downloaded PDF and the email text keep them.
- The release and indemnity wording needs counsel review under Maldivian law.
