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
