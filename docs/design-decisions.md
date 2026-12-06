# Design decisions: where the build differs from Figma

The Figma file's **Web App design** page is the visual source for the web app. The **App Design** (mobile) frames only
guide how the same web app lays out on a phone; there is no separate mobile app.

Where Figma and the PRD disagree, the PRD wins. Each case is listed here with the reason. Every change keeps Figma's
design system: Inter, the brand blue `#32A7F4`, 60px fields and buttons with 12px corners, 20px-corner modals and the
same spacing.

## Authentication

| Screen | Figma | Build | Why |
|---|---|---|---|
| All auth steps | Modals over the dimmed, blurred landing page | Same. The backdrop is an exported image of that landing frame, and × goes back to the landing page | An image costs nothing to render; drawing the live landing page behind every form would add JavaScript for a blurred background. |
| Sign-up fields | First name, last name, "Email or phone number"; no password | First name, last name, email, password, confirm password | The PRD asks for email and password sign-up with email verification. The phone number is collected later, in onboarding and settings. |
| Email verification | 6-digit code in segmented boxes | A one-time link, in Figma's "Please check your email" modal, with resend | Uses the sign-in library's built-in verification: single-use tokens, stored hashed and tied to the address. The link opens a page that needs a click, so email scanners can't use it up. The modal checks every few seconds, so it moves on by itself once the link is opened in another tab. |
| Sign-in "Remember for 30 days" | Checkbox | Not shown | Sessions follow one server policy for a finance app: 7 days at most, ending after 1 day idle. A checkbox that changes nothing would mislead users. |
| Welcome modal | "Go to Dashboard" and "Continue to KYC" | Only "Continue to KYC", with a note that the dashboard opens after verification | The PRD requires approved KYC before a salary account and any money features, so the dashboard is locked until then. A button that bounces back would confuse users. |
| Wrong account type | Not designed | An admin who signs in on the customer form gets a link to the admin console | Admins have their own sign-in (PRD). |

## Onboarding and KYC

| Screen | Figma | Build | Why |
|---|---|---|---|
| Layout | "Complete KYC": step list on the left, current step on the right, inside the app shell | Same. The top bar shows only the logo and sign out; the navigation tabs appear once identity is verified | Dashboard, rules and transactions need an approved KYC (PRD), so links to them would bounce. |
| Profile Basics | Country and phone number | Same. The dialling code follows the chosen country | Income (employer, salary, pay day) moved to the first setup-checklist step, as in Figma. It is still asked for before splits are set. |
| Region choice | Two selectable cards: Nigeria Identity, International ID | Both cards are shown; the one matching the user's country is selected, with a "Change country" link | The PRD routes KYC by region, so the country decides the provider. Letting a user in Ghana pick BVN would only fail at the provider. |
| International ID | Document type tabs and an upload box in our own page | "Submit for verification" opens the provider's secure page (Didit) for the document photo and liveness, then returns here | The hosted page captures the document and liveness check itself. Uploading the document to our server first would mean storing ID images we never need. |
| Biometrics Liveness | Camera preview and "Take shot" | Same, plus "Upload a photo" if the camera is blocked, and a re-enter-ID field after a reload | We only store the ID number masked, so after a reload the user types it again. Without an upload fallback, users with no camera access would be stuck. |
| "Skip step" | Shown on each KYC step | Not shown | The PRD requires approved KYC before a salary account or any money features, so skipping would only lead to a locked dashboard. |
| Results | "Identity Approved" modal | Same, plus "under review" and "couldn't verify" states with a status re-check | Every provider outcome needs a clear next step. |

## Setup checklist

| Screen | Figma | Build | Why |
|---|---|---|---|
| Layout | "Configure your Salary Partitions" modal over a dimmed dashboard | Same modal, on its own page under the setup top bar | The dashboard's figures come from the wallets and rules this modal creates, so it would sit behind the modal empty. |
| Steps | Income, Link Account (debit card or direct debit), Wallets, Recipients, Rules | Income, Wallets, Recipients, Rules | Money arrives through the salary account (PRD), not a linked card. The salary account details are shown at the top of the modal instead. |
| Footer | "Skip" and "Next" | "Skip setup"/"Back" and "Skip this step"/"Go to dashboard"; each form keeps its own save button | Saving moves to the next step, so a separate "Next" would duplicate it. Every step can be skipped and finished later from the dashboard. |

## Dashboard

| Part | Figma | Build | Why |
|---|---|---|---|
| Top bar | Tabs, search, notifications, profile | Same, without the search button | There is no app-wide search in the PRD; the transactions page has its own search. |
| Hero cards | Three notification cards | The three latest real notifications, or an "all caught up" card | Uses data the app already has instead of placeholder text. |
| Hero actions | "Export" and "Create Wallet" | Same, plus "Run split now" | The PRD lets a user start a split by hand; it shows exactly what will move before running. |
| Cash flow chart | Bars per period with a date-range picker | Bars for the last six months (wallets vs beneficiaries), with a hover breakdown | Salary arrives monthly, so monthly bars carry the signal; a custom range adds little for one salary a month. |
| Fund status | "Unavailable" badge | "Available" when the salary account holds enough for the active rules, otherwise "Unavailable" | Gives the badge a concrete meaning. |

## Destinations

| Part | Figma | Build | Why |
|---|---|---|---|
| Routes | One page with Wallets and Beneficiary tabs | `/destinations` (wallets) and `/destinations/beneficiaries`, each with its own detail page | Each tab and detail view has a shareable URL and the browser back button works. |
| Wallet detail actions | "Edit Wallet" and "Move" | Same, plus "Archive" | The PRD lets users remove a wallet; archiving keeps its history in the ledger. |
| Move | Opens a transfer | Moves money from the wallet back to the salary account, up to the wallet balance | That is the only wallet withdrawal the PRD defines. |
| Beneficiary "Next split" | A date | The next pay day, "Paused" or "No split rule" | A date only makes sense when an active rule will pay the beneficiary. |
| Active / Paused filter | Beneficiary status | Based on the beneficiary's split rule | Beneficiaries have no status of their own; their rule decides whether they get paid. |
| Download icon on transfers | Downloads a receipt | Opens the receipt, which can be printed or saved as PDF | Reuses the existing receipt instead of a second download format. |

## Split Rules

| Part | Figma | Build | Why |
|---|---|---|---|
| Rule name | Required "Rule Name" field | Stored on the rule (new optional `name` column); older rules without one show the destination name | Matches Figma without breaking rules created before the field existed. |
| Qualifying-inflow condition | "Every eligible inflow" dropdown | Not shown; rules run on every salary pay-in | The PRD has one trigger (salary arrives), so a single-option dropdown would only add noise. |
| Execution mode | "As money comes in" dropdown | Not shown; splits run automatically when salary lands, or by hand with "Run split now" | Same reason: the PRD defines no other execution modes. |
| Amount column | "Amount allocated this month" | "Per Salary": what the rule takes from the expected monthly salary, or "Skipped" / "Paused" | Shows exactly what the split engine will do, including fixed rules that no longer fit. |
| Header actions | "Add New Rule" | Same, plus "Run split now" | The PRD lets a user start a split by hand. |
| Priority column | Not shown | Shown first | Rules run in priority order, so the order explains the amounts. |

## Transactions

| Part | Figma | Build | Why |
|---|---|---|---|
| Search and tabs | Search box with All / Wallet / Beneficiary | Same, run on the server (`search` and `category` on `GET /transactions`) | Searching only the visible page would miss older entries. |
| Pagination | Numbered pages with a total ("Showing 10 of 2,045") | Numbered pages, one more page appears while older entries exist; no grand total | The API pages by cursor so long histories stay fast; counting every row on each request would slow it down. |
| Export Statement CSV | Button | Opens a date-range picker (this month by default), then downloads the CSV | The PRD asks for statements by date range. |
| Row checkboxes | Shown | Not shown | No bulk action exists for transactions. |
| Wallet and recipient filters | Not shown | Not on this page; each wallet and beneficiary page lists its own history | Keeps the page matching Figma without losing per-destination history. |

## Profile & Setting

| Part | Figma | Build | Why |
|---|---|---|---|
| Profile photo | Photo with "Change profile photo" | Initials avatar, no upload | The PRD has no profile photos; storing images would add file storage for no product gain. |
| "Tier 2" | Account tier under the name | Identity status ("Identity verified") | PaySplit has one tier; the KYC status is what the user needs to know. |
| Notifications | Push / SMS / Email tabs with several toggles each | One switch each for in-app and email notifications | The API stores those two channels (`PUT /me/preferences`); there is no push or SMS sender. |
| Password "Last updated" | Date under Password | "Changing it signs you out on your other devices." | No password-change date is stored; the sign-out note tells users what to expect. |
| Change password | Button | Button opens a form with current, new and confirm password | The PRD requires the current password to change it. |
| Saving | Not shown | "Save changes" appears in a section's title row once something in it changes | Each section saves on its own, so a failed save only affects that section. |
| Phone country code | Dropdown | Fixed to the country picked at onboarding | The country decides the KYC region, so it isn't changed here. |

## Admin

| Part | Figma | Build | Why |
|---|---|---|---|
| Top bar | Overview, Manage Users, Settings | Adds Pay-ins, Transfers and Audit log | The PRD's admin tooling covers pay-in and split inspection, transfer reconciliation and audit logs; these pages keep the shared table style. |
| "Pay salary" | Button on each user row | Sends a sandbox test pay-in through the same signed webhook, ledger and split as a real salary, then shows the split result | The PRD's admin test pay-in. Users who can't receive one show the reason instead of the button. |
| "Paid" on a row | Shown once paid | Not shown; "Total Amount Paid" shows what each user received | An admin can send more than one test salary. |
| Users tabs | All / Verified / Unverified | Same; Unverified is everyone not yet approved (`kycStatus=unverified`) | |
| KYC subtitle ("BVN + Biometrics ID") | Under the status | On the user's Profile & Verification tab | The list only stores the current status. |
| User tabs | Transactions, Split, Wallets, Beneficiary, Profile & Verification | Same, plus "Pay-ins & Splits" | Split inspection needs each pay-in's split run. |
| Transactions tab | Opens a receipt | No receipt link; same search, tabs and paging as the customer page (`GET /admin/users/:id/transactions`) | Receipts are a customer view. |
| Beneficiary actions | View and delete | No actions | Admins read customer data; they don't change it. |
| "Allocated This Month" | Per rule | "Per Salary", as on the customer's Split Rules page | Same reason as the customer page. |
| Settings | Inline password form, Sign Out | Same | |
