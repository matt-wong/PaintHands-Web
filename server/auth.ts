import { betterAuth } from "better-auth";
import { CamelCasePlugin, Kysely, PostgresDialect } from "kysely";
import { pool } from "./db";

// Sign in with Google. Better Auth keeps people and sessions in our database.
export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: {
    // Turns Better Auth's names (userId) into our columns' (user_id)
    db: new Kysely<any>({
      dialect: new PostgresDialect({ pool }),
      plugins: [new CamelCasePlugin()],
    }),
    type: "postgres",
  },
  advanced: { database: { generateId: "uuid" } },
  // A failed sign-in goes back to the page, which shows a message
  onAPIError: { errorURL: "/" },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      prompt: "select_account",
    },
  },
  user: {
    modelName: "users",
    fields: { image: "avatarUrl" },
    // Only lets in people on the list, checked at every sign-in
    validateUserInfo({ user }) {
      const allowed = process.env.ALLOWED_EMAILS?.toLowerCase().match(/[^\s,]+/g);
      if (user.emailVerified && allowed?.includes(user.email!.toLowerCase())) return;
      return { error: "not_allowed" };
    },
  },
  session: { modelName: "sessions" },
  account: { modelName: "accounts" },
  verification: { modelName: "verifications" },
});
