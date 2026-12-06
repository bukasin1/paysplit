import type { Route } from "next";

/** Every page in the web app. Links, redirects and guards use these instead of typing paths. */
export const routes = {
  home: "/",
  login: "/login",
  signup: "/signup",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  verifyEmail: "/verify-email",
  onboarding: "/onboarding",
  verifyIdentity: "/verify-identity",
  setup: "/setup",
  dashboard: "/dashboard",
  transactions: "/transactions",
  /** Destinations opens on the wallets tab. */
  wallets: "/destinations",
  wallet: (id: string) => `/destinations/wallets/${id}` as Route,
  beneficiaries: "/destinations/beneficiaries",
  beneficiary: (id: string) => `/destinations/beneficiaries/${id}` as Route,
  rules: "/rules",
  salaryAccount: "/salary-account",
  settings: "/settings",
  admin: {
    login: "/admin/login",
    overview: "/admin/overview",
    users: "/admin/users",
    user: (id: string) => `/admin/users/${id}` as Route,
    payins: "/admin/payins",
    transfers: "/admin/transfers",
    audit: "/admin/audit",
    settings: "/admin/settings",
    splitRun: (id: string) => `/admin/split-runs/${id}` as Route,
  },
} as const;

/** A link from the server (e.g. a notification), used only when it points inside this app. */
export function internalLink(path: string | null | undefined): Route | null {
  return path?.startsWith("/") && !path.startsWith("//")
    ? (path as Route)
    : null;
}
