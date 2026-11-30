/**
 * Maintenance that needs the service role key. Run by hand from a developer's
 * machine, never deployed. Acts on the project in NEXT_PUBLIC_SUPABASE_URL
 * with SUPABASE_SERVICE_ROLE_KEY, from the environment or .env.local.
 *
 *   npm run maintenance -- delete-user <email>
 *     Removes the user's files, then the user; the database deletes their rows.
 *
 *   npm run maintenance -- seed-demo
 *     Fills the demo account (DEMO_ACCOUNT_EMAIL, DEMO_ACCOUNT_PASSWORD) with
 *     invented data, replacing what it holds, and makes it read-only. Creates
 *     it when there is none; refuses an existing account that is not read-only.
 *
 *   npm run maintenance -- remove-unreferenced-files
 *     Removes files no document version names, such as those a failed
 *     deletion left behind. Files younger than an hour are left alone: their
 *     upload may not have stored its row yet.
 *
 * Each mode lists what it would remove and removes nothing until "yes" is typed.
 */
import { createInterface } from "node:readline/promises";
// CommonJS: no named exports under ESM.
import nextEnv from "@next/env";
import {
  clearAccount,
  deleteUser,
  findUser,
  importDataset,
  getMaintenanceTarget,
  fetchReferencedStorageKeys,
  setUpReadOnlyAccount,
  createStorageOfAllUsers,
} from "@/adapters/supabase/maintenance";
import { readDemoAccount } from "@/app/auth/_utils/demo-account";
import { UNREFERENCED_FILE_GRACE_PERIOD_MS, findUnreferencedFiles } from "@/domain/document/rules";
import type { StoredFile } from "@/domain/document/storage";
import { demoDataset } from "./demo/dataset";

const Mode = {
  DeleteUser: "delete-user",
  SeedDemo: "seed-demo",
  RemoveUnreferencedFiles: "remove-unreferenced-files",
} as const;

const usage = `Usage:
  npm run maintenance -- ${Mode.DeleteUser} <email>
  npm run maintenance -- ${Mode.SeedDemo}
  npm run maintenance -- ${Mode.RemoveUnreferencedFiles}`;

function printFiles(files: readonly StoredFile[]) {
  for (const file of files) {
    console.log(`  ${file.key}  created ${file.createdAt.toISOString()}`);
  }
}

async function askConfirmation(question: string): Promise<boolean> {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question(`${question} Type "yes" to go ahead: `);
  prompt.close();
  return answer.trim() === "yes";
}

async function deleteUserWithFiles(email: string): Promise<void> {
  const user = await findUser(email);
  if (user === null) {
    console.log(`No user has the address ${email}.`);
    return;
  }
  const userId = user.id;
  const storage = createStorageOfAllUsers();
  const files = await storage.listOwnedBy(userId);
  console.log(`User ${email} (${userId}) has ${files.length} file(s):`);
  printFiles(files);
  if (!(await askConfirmation(`Remove these files, then the user and all their data?`))) {
    console.log("Nothing removed.");
    return;
  }
  // Files first: once the user is gone, nothing names them any more.
  await storage.remove(files.map((file) => file.key));
  console.log(`Removed ${files.length} file(s).`);
  await deleteUser(userId);
  console.log(`Deleted user ${email}.`);
}

async function seedDemo(): Promise<void> {
  const account = readDemoAccount();
  if (account === null) {
    console.error("Set DEMO_ACCOUNT_EMAIL and DEMO_ACCOUNT_PASSWORD first.");
    process.exitCode = 1;
    return;
  }
  const existing = await findUser(account.email);
  if (existing && !existing.isReadOnly) {
    // Its data would be replaced: it may be a real account.
    console.error(`${account.email} is an ordinary account, not read-only. Nothing changed.`);
    process.exitCode = 1;
    return;
  }
  const dataset = demoDataset(new Date());
  console.log(
    existing
      ? `The read-only account ${account.email} (${existing.id}) exists; everything it holds will be replaced.`
      : `There is no account ${account.email}; it will be created.`,
  );
  console.log(
    `It will hold ${dataset.applications.length} application(s) and ${dataset.documents.length} document(s), and sign in with DEMO_ACCOUNT_PASSWORD.`,
  );
  if (!(await askConfirmation("Go ahead?"))) {
    console.log("Nothing changed.");
    return;
  }
  const userId = await setUpReadOnlyAccount(account.email, account.password);
  await clearAccount(userId);
  await importDataset(userId, dataset);
  console.log(`Filled the read-only account ${account.email} (${userId}).`);
}

async function removeUnreferencedFiles(): Promise<void> {
  const storage = createStorageOfAllUsers();
  // Files before keys: a row stored in between only adds a key.
  const files = await storage.listAll();
  const referenced = await fetchReferencedStorageKeys();
  const removable = findUnreferencedFiles(files, referenced, new Date());
  const hours = UNREFERENCED_FILE_GRACE_PERIOD_MS / (60 * 60 * 1000);
  console.log(
    `Storage holds ${files.length} file(s); ${referenced.size} are named by a document version.`,
  );
  if (removable.length === 0) {
    console.log(`No file older than ${hours} hour(s) is unreferenced. Nothing to remove.`);
    return;
  }
  console.log(`${removable.length} file(s) older than ${hours} hour(s) are unreferenced:`);
  printFiles(removable);
  if (!(await askConfirmation("Remove them?"))) {
    console.log("Nothing removed.");
    return;
  }
  await storage.remove(removable.map((file) => file.key));
  console.log(`Removed ${removable.length} file(s).`);
}

nextEnv.loadEnvConfig(process.cwd());
const [mode, argument] = process.argv.slice(2);
console.log(`Target: ${getMaintenanceTarget()}`);

if (mode === Mode.DeleteUser && argument) {
  await deleteUserWithFiles(argument);
} else if (mode === Mode.SeedDemo) {
  await seedDemo();
} else if (mode === Mode.RemoveUnreferencedFiles) {
  await removeUnreferencedFiles();
} else {
  console.error(usage);
  process.exitCode = 1;
}
