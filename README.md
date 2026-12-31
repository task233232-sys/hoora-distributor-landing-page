# Hoora wholesale catalogue, admin panel and Sales CRM

Retailers can compare wholesale prices, MRPs, margins and minimum quantities, then select products for one enquiry. Use [Hoora Admin](http://127.0.0.1:8041/admin/) to edit the catalogue and landing page, preview changes on mobile and desktop, and publish them on this computer.

**[Admin guide and full list of controls](ADMIN.md)** · [Sales CRM guide](CRM.md) · [Published page](http://127.0.0.1:8041/) · [Price list](http://127.0.0.1:8041/#prices)

## Start the local workspace

If the server is offline, run this command from the project folder with Node.js 24. No package installation is needed.

```sh
node server.mjs
```

Keep the terminal open. The server uses port 8041 and listens only on this computer. [Sign in](http://127.0.0.1:8041/admin/login.html) to use Admin or Sales CRM. On first use, choose a password of 12 to 128 characters for `admin` and select **Create admin account**. There is no default password. If `HOORA_ADMIN_PASSWORD` is set before the first start, it supplies the initial admin password only when no accounts file exists.

**Publish** updates `site/content.js` locally. It does not deploy a website. The prices, SKUs and minimum quantities are examples. Verify the commercial terms, offer, trust figures and media references before using them in a campaign. The OTP is simulated. No SMS or sales notifications are sent.

## Manage leads

In [Sales CRM](http://127.0.0.1:8041/admin/crm.html), the administrator can assign leads and [create executive logins](ADMIN.md#manage-executive-logins). No executive credentials are supplied. Executives see their assigned leads, follow-ups and personal performance. The administrator can practise with the [sample sheet](http://127.0.0.1:8041/admin/crm.html?sample=1), which resets on reload and never accesses local leads.

Leads save locally by default. To use a Google Sheet as the CRM database, follow the [one-time setup](ADMIN.md#connect-google-sheets) in [Admin → Lead storage](http://127.0.0.1:8041/admin/#storage). The selected tab holds the lead data. Accounts, team settings and allocation rules stay on this computer.

To collect website tests, enable **Save test enquiries to Sales CRM** in **Enquiry form** and publish. Follow the [enquiry test steps](ADMIN.md#test-the-enquiry-flow). Keep `.hoora/` private. Back up `accounts.json` and `crm.json` together with the draft and page history in `state.json`. Back up the connected spreadsheet separately.

## Other ways to review the page

The [static page on port 8040](http://127.0.0.1:8040/index.html) and its [layout switcher](http://127.0.0.1:8040/preview.html#mobile) use the same published content. Refresh after publishing. To run this optional preview separately, use

```sh
python3 -m http.server 8040 --bind 127.0.0.1 --directory site
```

For offline review, download the published HTML from **Version history** or run `node design/export.mjs` to rebuild `Hoora-Wholesale.html`. The file embeds the page styles, scripts, fonts and images. Generate a fresh copy after changes. The static and offline versions cannot save enquiries.
