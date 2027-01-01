// For the owner of the database: sets a new password without knowing the old one.
// Started by set-password.bat. The password is typed by hand and never shown or written to a file.
import "dotenv/config";
import readline from "node:readline";
import { Writable } from "node:stream";
import bcrypt from "bcryptjs";
import { prisma } from "../src/config/db.js";
import * as repo from "../src/modules/auth/auth.repository.js";

const ROLE_NAMES: Record<string, string> = {
  SUPER_ADMIN: "site administrator",
  MOSQUE_ADMIN: "mosque administrator",
  STAFF: "mosque staff",
  PUBLIC: "no special rights",
};

let hidden = false;
const screen = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
// No history: otherwise the arrow keys would bring a typed password back at the next question.
const keyboard = readline.createInterface({ input: process.stdin, output: screen, terminal: true, historySize: 0 });
keyboard.on("close", () => process.exit());

function ask(question: string, secret = false): Promise<string> {
  return new Promise((resolve) => {
    keyboard.question(question, (answer) => {
      hidden = false;
      if (secret) console.log();
      resolve(answer);
    });
    hidden = secret;
  });
}

async function askNewPassword(currentHash: string): Promise<string> {
  for (;;) {
    const password = await ask("New password (at least 8 characters, you will not see it): ", true);
    if (password.length < 8) console.log("  That is too short.");
    else if (await bcrypt.compare(password, currentHash)) console.log("  The account already has this password. Choose another one.");
    else if ((await ask("The same password again: ", true)) !== password) console.log("  The two were not the same. Try again.");
    else return password;
  }
}

async function main() {
  console.log(`Database: ${new URL(process.env.DATABASE_URL ?? "").hostname}\n`);
  for (;;) {
    const email = (await ask("Email of the account (only Enter to finish): ")).trim().toLowerCase();
    if (!email) return;

    const user = await repo.findUserByEmail(email);
    if (!user) {
      const admins = await prisma.user.findMany({ where: { role: "SUPER_ADMIN" }, select: { email: true } });
      console.log("  There is no account with this email.");
      console.log(`  Site administrators in this database: ${admins.map((a) => a.email).join(", ") || "none"}\n`);
      continue;
    }
    console.log(`  Found: ${ROLE_NAMES[user.role] ?? user.role}`);
    if (user.status !== "active") console.log(`  This account is blocked (${user.status}), so it cannot sign in with any password.`);
    if (user.twoFactorEnabled) console.log("  Two-step sign-in is on: you also need the code from the authenticator app.");

    const passwordHash = await bcrypt.hash(await askNewPassword(user.passwordHash), 12);
    await prisma.$transaction([
      repo.updateUser(user.id, { passwordHash }),
      repo.revokeAllUserTokens(user.id),
      repo.deleteAllUserSessions(user.id),
    ]);
    console.log(`  Saved. ${email} now has the new password, and all its devices must sign in again.\n`);
  }
}

main()
  .catch((err: Error) => {
    console.error(`\nIt did not work, and nothing was changed for this account:\n${err.message.trim()}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    keyboard.close();
  });
