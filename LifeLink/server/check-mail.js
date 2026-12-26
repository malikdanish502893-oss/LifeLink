import fs from "node:fs";
import { mailer } from "./accounts.js";
if (fs.existsSync(".env")) process.loadEnvFile(".env");
const mail = mailer(process.env);
try {
  if (!mail?.verify) throw Error();
  await mail.verify();
  console.log(
    "SMTP connection and authentication succeeded. Register with your own email to test inbox delivery.",
  );
} catch {
  console.error(
    "SMTP check failed. Verify the .env file, sender, port, network access and app password.",
  );
  process.exitCode = 1;
}
