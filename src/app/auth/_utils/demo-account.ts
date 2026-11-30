export type DemoAccount = { email: string; password: string };

/**
 * The demo account's credentials, or null when this deployment has none.
 * Server-only; the maintenance script reads the same variables to create it.
 */
export function readDemoAccount(): DemoAccount | null {
  const email = process.env.DEMO_ACCOUNT_EMAIL;
  const password = process.env.DEMO_ACCOUNT_PASSWORD;
  return email && password ? { email, password } : null;
}
