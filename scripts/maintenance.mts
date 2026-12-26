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
 *   npm run maintenance -- import-applications <email> <file>
 *     REPLACES, never adds: deletes every application of the account, then
 *     loads those in the file: an array of applications in the JSON format
 *     (docs/application-json.md), each with a statusHistory array of
 *     { status, at }, oldest first. Creates the
 *     account when there is none; refuses a read-only one. Reports every
 *     refused record before writing anything, then what the account holds.
 *     DELETES THE ACCOUNT'S APPLICATIONS, their status history and
 *     attachments, whatever was recorded since the last import.
 *
 *   npm run maintenance -- load-descriptions <email> <file> [--dry-run]
 *     Writes collected job descriptions into applications the account already
 *     holds, found by id, replacing any description there. The file is an
 *     array of { id, company, appliedAt, result, markdown }; only entries with
 *     the result "collected" are written. One refused entry refuses the file.
 *     With --dry-run it reports what it would write and ends there.
 *
 * Each mode says what it would change and changes nothing until "yes" is typed.
 * Before any mode runs, a target other than the local stack is named, and the
 * run goes on only once its project reference is typed.
 *
 * To act on a hosted project, keep its values in a file of their own and pass
 * it to Node; they take precedence over .env.local:
 *
 *   npx tsx --env-file=.env.hosted scripts/maintenance.mts seed-demo
 */
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
// CommonJS: no named exports under ESM.
import nextEnv from "@next/env";
import {
  clearAccount,
  createApplicationRepositoryOfAllUsers,
  deleteApplications,
  deleteUser,
  findOrCreateUser,
  findUser,
  importDataset,
  getMaintenanceTarget,
  fetchReferencedStorageKeys,
  setUpReadOnlyAccount,
  createStorageOfAllUsers,
} from "@/adapters/supabase/maintenance";
import type { MaintenanceTarget } from "@/adapters/supabase/maintenance-target";
import { readDemoAccount } from "@/app/auth/_utils/demo-account";
import { applicationStatuses, MAX_JOB_DESCRIPTION_LENGTH } from "@/domain/application/model";
import {
  type DescriptionPlan,
  DescriptionProblemKind,
  type DescriptionWrite,
  planDescriptions,
  writeDescriptions,
} from "@/domain/dataset/descriptions";
import {
  type ImportProblem,
  ImportProblemKind,
  readImportedApplication,
  summarizeImport,
  UNDATED_STATUS_DAYS_AFTER_FIRST_STEP,
} from "@/domain/dataset/import";
import { UNREFERENCED_FILE_GRACE_PERIOD_MS, findUnreferencedFiles } from "@/domain/document/rules";
import type { StoredFile } from "@/domain/document/storage";
import { toIsoDay } from "@/lib/date";
import { demoDataset } from "./demo/dataset";

const Mode = {
  DeleteUser: "delete-user",
  SeedDemo: "seed-demo",
  RemoveUnreferencedFiles: "remove-unreferenced-files",
  ImportApplications: "import-applications",
  LoadDescriptions: "load-descriptions",
} as const;

const DRY_RUN_FLAG = "--dry-run";

const USAGE = `Usage:
  npm run maintenance -- ${Mode.DeleteUser} <email>
  npm run maintenance -- ${Mode.SeedDemo}
  npm run maintenance -- ${Mode.RemoveUnreferencedFiles}
  npm run maintenance -- ${Mode.ImportApplications} <email> <file>
    REPLACES, never adds: first DELETES ALL the account's applications,
    with their history and attachments, then loads the file.
  npm run maintenance -- ${Mode.LoadDescriptions} <email> <file> [${DRY_RUN_FLAG}]`;

function printFiles(files: readonly StoredFile[]) {
  for (const file of files) {
    console.log(`  ${file.key}  created ${file.createdAt.toISOString()}`);
  }
}

// One reader for the whole run: a second one would lose lines the first had
// already buffered from piped input.
const prompt = createInterface({ input: process.stdin, output: process.stdout });
const answers: AsyncIterator<string> = prompt[Symbol.asyncIterator]();

async function askFor(question: string): Promise<string> {
  process.stdout.write(question);
  const answer = await answers.next();
  return answer.done ? "" : answer.value.trim();
}

async function askConfirmation(question: string): Promise<boolean> {
  return (await askFor(`${question} Type "yes" to go ahead: `)) === "yes";
}

/** Local: says so. Hosted: names the project and goes on only once its reference is typed. */
async function confirmTarget(target: MaintenanceTarget): Promise<boolean> {
  if (target.isLocal) {
    console.log(`Target: the local stack at ${target.url}`);
    return true;
  }
  console.log(`Target: the HOSTED project ${target.projectReference} at ${target.url}`);
  console.log("This acts on real data with the service role key, bypassing every policy.");
  const typed = await askFor(`Type the project reference to act on it: `);
  return typed === target.projectReference;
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

function formatProblem(problem: ImportProblem): string {
  switch (problem.kind) {
    case ImportProblemKind.NotAnObject:
      return "not an object";
    case ImportProblemKind.RejectedValue:
      return `${problem.field}: does not fit, got ${JSON.stringify(problem.value)}`;
    case ImportProblemKind.UnknownKey:
      return `${problem.key}: unknown field`;
    case ImportProblemKind.InvalidField:
      return `${problem.field}: refused by the application schema`;
    case ImportProblemKind.HistoryNotOldestFirst:
      return "statusHistory: not oldest first";
  }
}

function describeRecord(record: unknown): string {
  if (typeof record !== "object" || record === null) {
    return "";
  }
  const { companyName, positionTitle } = record as Record<string, unknown>;
  return ` (${String(companyName)} / ${String(positionTitle)})`;
}

async function importApplications(email: string, path: string): Promise<void> {
  const records: unknown = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(records)) {
    console.error(`${path} does not hold an array of applications. Nothing changed.`);
    process.exitCode = 1;
    return;
  }
  const now = new Date();
  const readings = records.map((record: unknown) => readImportedApplication(record, now));
  const accepted = readings.flatMap((reading) => (reading.isOk ? [reading] : []));
  console.log(`${path} holds ${records.length} record(s); ${accepted.length} can be imported.`);
  readings.forEach((reading, index) => {
    if (!reading.isOk) {
      console.log(`  Record ${index + 1}${describeRecord(records[index])} is refused:`);
      for (const problem of reading.problems) {
        console.log(`    ${formatProblem(problem)}`);
      }
    }
  });
  const undatedCount = accepted.filter((reading) => reading.isCurrentStatusUndated).length;
  if (undatedCount > 0) {
    console.log(
      `${undatedCount} record(s) end in a status their history does not date; it is dated ${UNDATED_STATUS_DAYS_AFTER_FIRST_STEP} days after their first step.`,
    );
  }
  if (accepted.length === 0) {
    console.log("Nothing to import. Nothing changed.");
    return;
  }

  const existing = await findUser(email);
  if (existing?.isReadOnly) {
    console.error(`${email} is a read-only account. Nothing changed.`);
    process.exitCode = 1;
    return;
  }
  const applications = createApplicationRepositoryOfAllUsers();
  if (existing) {
    const held = await applications.listWithStatusHistory(existing.id);
    console.log(
      `${email} (${existing.id}) holds ${held.length} application(s); ALL of them will be deleted and replaced, not added to.`,
    );
  } else {
    console.log(`There is no account ${email}; it will be created, signing in by magic link.`);
  }
  if (!(await askConfirmation(`Import ${accepted.length} application(s)?`))) {
    console.log("Nothing changed.");
    return;
  }
  const user = existing ?? (await findOrCreateUser(email));
  await deleteApplications(user.id);
  await importDataset(user.id, {
    documents: [],
    applications: accepted.map((reading) => reading.application),
  });

  const landed = await applications.listWithStatusHistory(user.id);
  const { countByStatus, appliedRange, movedPastAppliedCount } = summarizeImport(landed);
  const timeZone = user.timeZone ?? "UTC";
  console.log(`${email} (${user.id}) now holds ${landed.length} application(s):`);
  for (const status of applicationStatuses) {
    console.log(`  ${status.padEnd(11)} ${countByStatus[status]}`);
  }
  console.log(
    appliedRange === null
      ? "  No applied dates."
      : `  Applied from ${toIsoDay(appliedRange.first, timeZone)} to ${toIsoDay(appliedRange.last, timeZone)} (${timeZone}).`,
  );
  console.log(`  ${movedPastAppliedCount} reached a status beyond applied.`);
}

const descriptionProblemTexts: Record<DescriptionProblemKind, string> = {
  [DescriptionProblemKind.Malformed]: "not an entry with a valid id, result and markdown",
  [DescriptionProblemKind.RepeatedId]: "the id is in the file more than once",
  [DescriptionProblemKind.UnknownApplication]: "the account has no application with this id",
  [DescriptionProblemKind.MissingText]: "collected, but without text",
  [DescriptionProblemKind.UnexpectedText]: "not collected, but with text",
  [DescriptionProblemKind.TooLong]: `the text is over ${MAX_JOB_DESCRIPTION_LENGTH} characters`,
  [DescriptionProblemKind.UnstorableText]:
    "the text holds a character the database cannot store (NUL or half of a surrogate pair)",
};

function describeEntry(entry: unknown): string {
  if (typeof entry !== "object" || entry === null) {
    return "";
  }
  const { id, company } = entry as Record<string, unknown>;
  return ` (${String(company)}, ${String(id)})`;
}

function printWriteCounts(writes: readonly DescriptionWrite[]) {
  const replacedCount = writes.filter((write) => write.isReplacement).length;
  console.log(`  ${writes.length - replacedCount} without a description before`);
  console.log(`  ${replacedCount} replacing one already there`);
}

function printSkippedCounts({ skippedCountByResult }: DescriptionPlan) {
  const counts = Object.entries(skippedCountByResult);
  console.log(`Skipped: ${counts.reduce((total, [, count]) => total + count, 0)}`);
  for (const [result, count] of counts) {
    console.log(`  ${count} ${result}`);
  }
}

/** The array the file holds, or null when it holds anything else. */
async function readJsonArray(path: string): Promise<unknown[] | null> {
  const text = await readFile(path, "utf8");
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function loadDescriptions(
  email: string,
  path: string,
  { isDryRun }: { isDryRun: boolean },
): Promise<void> {
  const entries = await readJsonArray(path);
  if (entries === null) {
    console.error(`${path} does not hold a JSON array. Nothing changed.`);
    process.exitCode = 1;
    return;
  }
  const user = await findUser(email);
  if (user === null || user.isReadOnly) {
    console.error(
      user === null
        ? `No user has the address ${email}. Nothing changed.`
        : `${email} is a read-only account. Nothing changed.`,
    );
    process.exitCode = 1;
    return;
  }

  const applications = createApplicationRepositoryOfAllUsers();
  const check = await planDescriptions(applications, user.id, entries);
  if (!check.isOk) {
    console.error(`${path} is refused; ${check.problems.length} problem(s):`);
    for (const { index, kind } of check.problems) {
      console.error(
        `  Entry ${index + 1}${describeEntry(entries[index])}: ${descriptionProblemTexts[kind]}`,
      );
    }
    console.error("Nothing changed.");
    process.exitCode = 1;
    return;
  }

  const { plan } = check;
  console.log(`${path} holds ${entries.length} entries; all pass.`);
  console.log(`To write into ${email} (${user.id}): ${plan.writes.length}`);
  printWriteCounts(plan.writes);
  printSkippedCounts(plan);
  if (isDryRun) {
    console.log("Dry run. Nothing changed.");
    return;
  }
  if (plan.writes.length === 0) {
    console.log("Nothing to write. Nothing changed.");
    return;
  }
  if (!(await askConfirmation(`Write ${plan.writes.length} description(s)?`))) {
    console.log("Nothing changed.");
    return;
  }

  const { written, error } = await writeDescriptions(applications, user.id, plan.writes);
  console.log(`Written: ${written.length}`);
  printWriteCounts(written);
  printSkippedCounts(plan);
  if (error !== null) {
    console.error(
      `Stopped with ${plan.writes.length - written.length} not confirmed as written. Run the same file again to finish.`,
      error,
    );
    process.exitCode = 1;
  }
}

nextEnv.loadEnvConfig(process.cwd());
const [mode, argument, secondArgument, ...options] = process.argv.slice(2);
const isDryRun = options.length === 1 && options[0] === DRY_RUN_FLAG;

if (!(await confirmTarget(getMaintenanceTarget()))) {
  console.error("That is not the project reference. Nothing was read or changed.");
  process.exitCode = 1;
} else if (mode === Mode.DeleteUser && argument) {
  await deleteUserWithFiles(argument);
} else if (mode === Mode.SeedDemo) {
  await seedDemo();
} else if (mode === Mode.RemoveUnreferencedFiles) {
  await removeUnreferencedFiles();
} else if (mode === Mode.ImportApplications && argument && secondArgument) {
  await importApplications(argument, secondArgument);
} else if (
  mode === Mode.LoadDescriptions &&
  argument &&
  secondArgument &&
  // Anything else, such as a misspelt flag, must not become a real run.
  (options.length === 0 || isDryRun)
) {
  await loadDescriptions(argument, secondArgument, { isDryRun });
} else {
  console.error(USAGE);
  process.exitCode = 1;
}
prompt.close();
