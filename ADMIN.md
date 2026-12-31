# Hoora Admin guide

Open [Hoora Admin](http://127.0.0.1:8041/admin/) to edit the retailer landing page. **Publish** updates the page on this computer only. The workspace has no public deployment or live SMS service.

## Sign in

If the panel is offline, [start the local server](README.md#start-the-local-workspace). Open the [sign-in page](http://127.0.0.1:8041/admin/login.html) on this computer. The first administrator chooses a password of 12 to 128 characters for the username `admin` and selects **Create admin account**. There is no default password. If you set `HOORA_ADMIN_PASSWORD` before the accounts file exists, use that password to sign in. Changing the environment variable later cannot reset an existing password.

Use the profile circle at the top right to change your password or sign out. Sign out before switching accounts in a shared browser. Sessions end after eight hours or when the server restarts, whichever comes first.

## Manage executive logins

1. Open [Sales CRM → Team](http://127.0.0.1:8041/admin/crm.html#team), choose **Add member**, fill in the details and select **Save changes**.
2. In the saved member’s **CRM login** column, choose **Set up**. Enter a unique username and a temporary password of 12 to 128 characters, then select **Create login**. Saving a team member alone creates no credentials.
3. Give the executive their details privately. They must [sign in](http://127.0.0.1:8041/admin/login.html) on this computer and replace the temporary password within 15 minutes of signing in. The same step applies after a password reset. See [executive permissions](CRM.md#executive-access).

Select **Active** or **Disabled** in the same column to change the username, reset the password, disable or enable the login, or **Sign out everywhere**. A username change, password reset or disabled login ends the executive’s active sessions. **Sign out everywhere** preserves the current credentials.

**Availability and sign-in are separate.** Disabling access keeps existing leads and allocation settings. To pause new automatic assignments, mark the member away and save. To move existing leads, reassign them in **Leads**.

## Make your first change

1. Open **Products**, select a product, change its wholesale price and choose **Save changes**. Product and category actions and Overview switches update the draft. In the other page editors, choose **Save draft** before leaving.
2. Select **Preview** and switch between **Mobile** and **Desktop**. Check the product details, price list and advertised margin.
3. Select **Publish**, review all changed sections and confirm **Publish changes**. This publishes the entire draft. Refresh the [retailer page](http://127.0.0.1:8041/) or the [static preview](http://127.0.0.1:8040/index.html) if already open.

## What you can control

Open **Settings** in the sidebar to access Hero & offer, Trust & media, Warehouse, Enquiry form, FAQs, Brand & footer and Version history.

| Admin screen | Controls |
| --- | --- |
| Overview | Check active products, categories and new enquiries. Show or hide the hero, trust figures, warehouse, product carousel, media logos and FAQs. The price list and enquiry form stay visible. |
| [Sales CRM](CRM.md) | Add or import leads, review website tests, assign executives, edit statuses and remarks, schedule follow-ups, export results and review conversions. Manage executive logins, availability and allocation. |
| [Lead storage](http://127.0.0.1:8041/admin/#storage) | Connect a Google Sheet, select the active tab, check the lead count, refresh from Sheets or return to local storage. |
| Products | Add, edit, duplicate, preview, hide, reorder or delete products. Set name, SKU, description, photo, primary and additional categories, pack size, unit, wholesale price, MRP and minimum quantity. Export prices or import updates by SKU. |
| Categories | Add, rename and reorder price filters. Move linked products to a replacement category before deleting a category. Keep at least one category and one visible product. |
| Prices & carousel | Edit the table and carousel headings, product link text, automatic scrolling, seconds per product and margin animation in product details. The carousel follows the product order. |
| Hero & offer | Change the highlighted offer, audience, headline, advertised margin, starting investment, labels, buttons, highlight animation, image and image description. Add, edit, reorder or remove benefits, icons and desktop guide steps. |
| Trust & media | Edit three labels and values. Manage publication names, logos, order, optional HTTPS article links and seconds per loop. |
| Warehouse | Edit the label and heading. Add, replace, reorder or remove photos and edit captions and image descriptions. The first three appear on the page. Open a photo to browse the gallery. |
| Enquiry form | Change headings, buttons, selection links, field labels and placeholders. Show, hide or require store name and PIN code. Name and mobile number remain required. Switch local test capture on or off. |
| FAQs | Change the label and heading. Add, edit, reorder or remove questions and answers. |
| Brand & footer | Set the logo, accent colour, browser title, page description, navigation labels, support email, phone, location, contact link, privacy and terms links, and copyright. |
| Version history | Preview or discard the draft, view the published page, restore an earlier version, import or export draft JSON and download the published page for offline review. |

## Update prices in bulk

In **Products**, choose **Export CSV** to download the full draft catalogue. Keep each existing SKU unchanged. Edit **Wholesale**, **MRP**, **Min qty** and optionally **Visible** (`Yes` or `No`). Use positive whole numbers and keep wholesale at or below MRP. Add new SKUs in **Products** first. Choose **Import prices**, review the proposed changes and select **Apply to draft**.

Product margins are rounded to the nearest whole percent using `(MRP − wholesale price) ÷ MRP × 100`. A ₹420 cost and ₹600 MRP give 30% at MRP before other costs. **Hero & offer** sets the advertised percentage separately. Review any mismatch warning before publishing. Confirm sample rates, minimums, investment, brand claims and media references before using them in ads.

## Connect Google Sheets

Only an administrator can change [Lead storage](http://127.0.0.1:8041/admin/#storage). The connection takes effect immediately. Use one server per tab. **Everyone with access to the Google file can see all its leads.** Give executives CRM logins and keep the spreadsheet private to trusted administrators.

1. Once per server, [enable the Google Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com) and [create a dedicated service account and JSON key](https://developers.google.com/workspace/guides/create-credentials#service-account) in the same Google Cloud project. No project-wide Editor role or domain-wide delegation is needed.
2. In **Lead storage**, choose **Upload JSON key**. The server verifies the key with Google and stores it at `.hoora/google-service-account.json`. Keep it out of chat, Git and public folders. Server operators can instead set `GOOGLE_APPLICATION_CREDENTIALS` to a private service account JSON file before starting Node. Restart Node after replacing that file.
3. Copy the displayed email. In Google Sheets, share the intended workbook with this email as **Editor**. Paste the workbook link into **Lead storage** and select **Load tabs**.
4. Select a blank tab or an existing lead list with **Name** and **Mobile** in row 1. Review the lead count. A blank tab offers an optional copy of the current local leads. The preview makes no changes. Select **Use this tab → Connect tab** to add missing CRM columns and start using it.
5. Open **Sales CRM** to check the records. New CRM leads save to this tab. To collect test enquiries from the landing page, also enable [website capture](#test-the-enquiry-flow).

**Working in the sheet.** Enter complete rows with a name and a valid Indian mobile number. Existing contacts without CRM assignments start unassigned. New rows added after connection follow your allocation settings when synced. Change contact details, status, notes, order value or follow-up in the CRM or sheet. For a follow-up use a date and time such as `2027-01-15 14:30` in IST. Use the CRM for assignment and products. Leave the headers, timestamps, Hoora columns and hidden **Hoora data** column intact. Sort whole rows and avoid formulas in CRM fields. Other columns are left alone.

**Refreshing and recovery.** The CRM checks the tab on open and during periodic refreshes while in use. Use **Refresh leads** for an immediate read. Avoid editing the same row in both tools at once. If a save is unconfirmed, check the tab before retrying. If Google is unavailable or a row fails validation, fix the connection or row and refresh. The app never redirects failed saves to another dataset.

**Switching tabs.** **Disconnect** restores the previous local leads. It leaves the Google rows in place and keeps the current team and allocation settings. Leads whose executive has been removed return unassigned. Connect the next tab using the same steps. Disconnecting leaves the service account configured. To revoke its access, remove sharing in Google Sheets or retire the key in Google Cloud.

## Test the enquiry flow

1. In **Enquiry form**, enable local test capture and publish. This setting starts off. To test automatic assignment, first add available executives in [Sales CRM → Team](http://127.0.0.1:8041/admin/crm.html#team) and save your allocation settings.
2. Open the [local price list with sample campaign tags](http://127.0.0.1:8041/?utm_source=meta&utm_campaign=retailer_test#prices). Select products, enter fictional details and use the six-digit demo code shown on screen. No SMS is sent, the number is unverified and the sales team receives no notification.
3. Open [Sales CRM](http://127.0.0.1:8041/admin/crm.html) and refresh **Leads**. Select the retailer’s name to check the products, source, campaign and assignment. Website tests count in local reports. CRM changes take effect without publishing the page.

Only the published page on port 8041 saves test enquiries. Draft previews, port 8040 and offline copies skip storage. Turn capture off and publish again to stop collection. Existing leads stay in the selected storage. The separate [sample CRM](http://127.0.0.1:8041/admin/crm.html?sample=1) resets on reload and never accesses stored leads.

## Restore changes and keep backups

- **Discard draft** replaces all unpublished edits with the current published page. **Restore to draft** loads one of up to ten earlier published versions. Review it and publish to update the local page.
- **Export JSON** saves the draft settings and products. **Import JSON** replaces the draft after confirmation. The JSON references images by path and excludes image files, version history and CRM data. Referenced images must already exist in the project.
- For a full local backup, stop the server and copy the project folder, including `site/assets/`, `site/content.js` and the hidden `.hoora/` folder. Keep the copy private. Always back up and restore `.hoora/accounts.json` (usernames and password hashes) together with `.hoora/crm.json` (leads, team and allocation). The draft and page history live in `.hoora/state.json`. Restoring a page version leaves logins and CRM data unchanged.
- The first successful CRM write migrates any old `enquiries.json` records and retires that file.
- A local backup excludes the contents of the connected tab. Back up the entire workbook separately, including hidden columns. Treat the backup of `.hoora/` as sensitive because it may contain the service account key.
- Download the published HTML from **Version history** or run `node design/export.mjs` to regenerate `Hoora-Wholesale.html`. This review copy excludes the admin panel, draft changes, hidden products and Sales CRM. Use JSON for editable settings.

**Keep confidential material out of the page.** Uploads accept JPEG, PNG or WebP up to 5 MB. Files in `site/assets/uploads/` are accessible to anyone with the local site URL and file path, even before publication or after an item is hidden. Hidden product data can still be read in `site/content.js`. Hiding a section or discarding a draft leaves uploaded files in place.
