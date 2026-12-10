// Macht einen bestehenden Firebase-Auth-Benutzer zum Administrator (Custom Claim admin=true).
// Aufruf:  npm run set-admin -- deine@mail.de
// Benötigt die Variablen FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, FIREBASE_ADMIN_PRIVATE_KEY
// (z. B. aus .env.local: node --env-file=.env.local scripts/set-admin.mjs deine@mail.de).
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const email = process.argv[2];
if (!email) {
  console.error("Bitte E-Mail-Adresse angeben: npm run set-admin -- deine@mail.de");
  process.exit(1);
}
for (const v of ["FIREBASE_ADMIN_PROJECT_ID", "FIREBASE_ADMIN_CLIENT_EMAIL", "FIREBASE_ADMIN_PRIVATE_KEY"]) {
  if (!process.env[v]) {
    console.error(`Umgebungsvariable ${v} fehlt. Tipp: node --env-file=.env.local scripts/set-admin.mjs ${email}`);
    process.exit(1);
  }
}
initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, "\n"),
  }),
});
const user = await getAuth().getUserByEmail(email);
await getAuth().setCustomUserClaims(user.uid, { ...(user.customClaims ?? {}), admin: true });
console.log(`OK: ${email} (${user.uid}) ist jetzt Administrator. Bitte einmal ab- und wieder anmelden.`);
