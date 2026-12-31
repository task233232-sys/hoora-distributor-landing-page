# Hoora Sales CRM

[Sign in](http://127.0.0.1:8041/admin/login.html) on the computer running the local server. If the server is offline, [start the local workspace](README.md#start-the-local-workspace). The first administrator must [set up the admin account](ADMIN.md#sign-in). No executive credentials are supplied.

Use the profile circle at the top right to change your password or sign out. Sign out before switching accounts in a shared browser. Sessions last up to eight hours and end on server restart.

## Executive access

After first sign-in or a password reset, replace the temporary password within 15 minutes of signing in. Choose a password of 12 to 128 characters. Ask the administrator for a reset if you forget it.

- See only your assigned leads, scheduled callbacks and personal performance. Reassigned leads move to the new executive’s view.
- Select a lead to view its details and history. You can update **Status**, **Order value**, **Remarks** and **Next follow-up**. Save each lead separately. Times use Indian Standard Time (IST).
- The administrator handles new leads, contact corrections, assignments, bulk changes, imports and exports, team settings and landing page edits.

## Administrator access

Open **Sales CRM** from Admin or go directly to the [CRM](http://127.0.0.1:8041/admin/crm.html). Select the **Local CRM** or **Google Sheets** indicator to [manage lead storage](ADMIN.md#connect-google-sheets). Changes save to the active dataset without publishing the landing page. The [sample sheet](http://127.0.0.1:8041/admin/crm.html?sample=1) uses fictional data, resets on reload and never reads or writes stored leads.

### Leads and follow-ups

1. In **Leads**, choose **Add lead**. Enter a name and Indian mobile number. Leave **Executive** on **Auto** to use the saved allocation rule, choose an executive or leave the lead unassigned.
2. Select a name to see contact details, products and history. Change **Executive** or **Status** directly in the sheet. Click a city, value or remarks cell to edit it. Enter the order value in rupees when marking a sale **Converted**.
3. Set **Next follow-up** in Indian Standard Time (IST). **Follow-ups** lists open leads with scheduled times. A status change to **Follow-up** alone does not schedule a reminder. Check this tab for overdue calls. The CRM sends no automatic messages.
4. To work on multiple leads, select row numbers or checkboxes, then choose **Assign**, **Status** or the export icon.

### Bring in leads

**Website tests.** Follow the [enquiry test steps](ADMIN.md#test-the-enquiry-flow) to enable capture on the published local page. Each submission creates a lead with the selected products and any `utm_source` and `utm_campaign` tags. Repeat submissions can create separate leads. The on-screen OTP is simulated. There is no direct Meta lead sync.

**CSV.** Open **More (…) → Import CSV** and download the template. Only these columns are imported.

```csv
Name,Mobile,Store,City,PIN,Source,Campaign,Remarks
```

Name and Mobile are required. Use a 10-digit mobile number. Import up to 2,000 new leads per file, up to 5 MB. A duplicate number in the file or in the CRM stops the whole import. Correct the file and try again. **More (…)** also lets you choose columns and export current results. Keep exports private.

### Team & allocation

Open [Team](http://127.0.0.1:8041/admin/crm.html#team), add members, set availability and daily limits, choose a method and select **Save changes**. Use **Set up** in the saved member’s **CRM login** column to [create or manage their login](ADMIN.md#manage-executive-logins). Disabling a login leaves allocation unchanged. Mark the member away to pause new automatic assignments.

The rule applies to new website tests, imports and leads added with **Auto**. Existing assignments stay in place.

| Method | How it works |
| --- | --- |
| Round robin | Available executives take turns. |
| Percentage split | Shares must total 100%, including away members. Eligible executives split new leads in proportion to their positive shares. If the 40% member of a 40/30/30 team is away, the other two split leads evenly. |
| Manual | New leads remain unassigned until someone picks an executive. |

Automatic assignment skips away members and anyone at their daily limit. If no one qualifies, check **Unassigned** and assign those leads manually. A limit of **0** means unlimited. Counts reset at midnight IST. You can assign manually even when someone is away or at their limit. Each new assignment counts towards the recipient’s limit. Moving a lead does not return the previous executive’s slot. Reassign a member’s leads before removing them.

## Analytics

**Leads** and **Analytics** filter by lead creation date in IST. **Follow-ups** filters by the scheduled date. Reports use current executives and statuses, including local website tests. Administrators can click a nonzero employee or status count to open matching leads. Executive reports cover only leads currently assigned to that person.

- **Converted** counts leads currently marked Converted. **Conversion rate** divides that count by all leads matching the filters.
- **Converted value** adds the recorded order values of converted leads. It does not track payments.
- A lead counts once per selected product. Product totals can exceed the overall lead count.

For a full backup, keep `.hoora/accounts.json` and `.hoora/crm.json` together and follow the [private backup steps](ADMIN.md#restore-changes-and-keep-backups). CSV exports omit logins, team settings and lead history.
