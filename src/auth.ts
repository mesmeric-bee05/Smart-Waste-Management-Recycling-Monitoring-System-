import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import * as argon2 from "argon2";
import { randomBytes } from "node:crypto";
import { loginSchema } from "@/domain/schemas";
import { prisma, tenantTransaction } from "@/server/db";
import { runAsSystem } from "@/server/tenant-context";
import { writeAudit } from "@/server/audit";
import { allowRequest } from "@/server/rate-limit";
import { buildAuthCookieOverrides, resolveAuthCookiePolicy } from "@/server/auth-cookie-policy";

const authCookiePolicy = resolveAuthCookiePolicy(process.env);
const validRoles = ["ADMIN", "SUPERVISOR", "COLLECTOR"] as const;
const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

const authSecret = process.env.AUTH_SECRET;
// Auth.js builds callback/redirect URLs from the request Host header unless the
// public origin is pinned. In production we require AUTH_URL and stop trusting
// Host entirely, so a forged Host header cannot move a callback URL.
const authUrl = process.env.AUTH_URL?.trim();
if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build" && !authUrl)
  throw new Error(
    "AUTH_URL must be set to the public origin (for example https://wasteops.example.com) in production.",
  );
if (authUrl && !/^https?:\/\/[^/\s]+$/i.test(authUrl))
  throw new Error("AUTH_URL must be an absolute http(s) origin without a path.");
// Fail closed on a weak signing secret outside the build phase (the build uses a throwaway value).
if (
  process.env.NODE_ENV === "production" &&
  process.env.NEXT_PHASE !== "phase-production-build" &&
  (!authSecret || authSecret.length < 32)
)
  throw new Error("AUTH_SECRET must be set to at least 32 characters in production.");

// A throwaway hash keeps sign-in timing similar when the account does not exist,
// so response times do not reveal which emails are registered.
let dummyPasswordHash: Promise<string> | undefined;
function dummyHash() {
  dummyPasswordHash ??= argon2.hash(randomBytes(32).toString("hex"), ARGON2_OPTIONS);
  return dummyPasswordHash;
}

async function verifyPassword(hash: string, password: string) {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Left to Auth.js on purpose: it trusts the host only when AUTH_URL (or an
  // explicit opt-in) is present, and rejects requests otherwise. The proxy also
  // enforces ALLOWED_HOSTS when a deployment configures it.
  secret: authSecret,
  // Session lifetime: the cookie is refreshed while someone is working
  // (updateAge) and ends after eight hours regardless, so a shift does not get
  // cut off mid-task by a 20-minute timer while a forgotten session on a shared
  // machine still expires the same day.
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS, updateAge: 15 * 60 },
  pages: { signIn: "/login" },
  cookies: buildAuthCookieOverrides(authCookiePolicy),
  providers: [
    Credentials({
      credentials: { email: {}, password: { type: "password" } },
      async authorize(rawCredentials, request) {
        const requestLike = new Request("http://wasteops.local/auth", { headers: request.headers });
        if (!(await allowRequest(requestLike, "auth-login", 12, 60_000))) return null;
        // Auth.js includes callback/CSRF fields in the full form payload; validate only credential fields.
        const parsed = loginSchema.safeParse({
          email: rawCredentials?.email,
          password: rawCredentials?.password,
        });
        if (!parsed.success) return null;
        // Sign-in happens before any tenant is known: the credential lookup and
        // its lockout bookkeeping run on the trusted system path.
        return runAsSystem(async () => {
          const user = await prisma.user.findUnique({
            where: { email: parsed.data.email },
            select: {
              id: true,
              email: true,
              fullName: true,
              passwordHash: true,
              role: true,
              organizationId: true,
              isActive: true,
              failedLoginCount: true,
              lockedUntil: true,
            },
          });
          if (!user || !user.isActive) {
            await verifyPassword(await dummyHash(), parsed.data.password);
            return null;
          }
          if (user.lockedUntil && user.lockedUntil > new Date()) return null;
          if (!(await verifyPassword(user.passwordHash, parsed.data.password))) {
            await tenantTransaction(async (tx) => {
              const updated = await tx.user.update({
                where: { id: user.id },
                data: { failedLoginCount: { increment: 1 } },
                select: { failedLoginCount: true },
              });
              if (updated.failedLoginCount >= 5)
                await tx.user.update({
                  where: { id: user.id },
                  data: { lockedUntil: new Date(Date.now() + 15 * 60 * 1000) },
                });
              await writeAudit(tx, {
                organizationId: user.organizationId,
                actorId: null,
                action: "auth.failure",
                entityType: "User",
                entityId: user.id,
                metadata: { reason: "invalid_credentials" },
              });
            });
            return null;
          }
          await tenantTransaction(async (tx) => {
            await tx.user.update({
              where: { id: user.id },
              data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
            });
            await writeAudit(tx, {
              organizationId: user.organizationId,
              actorId: user.id,
              action: "auth.login",
              entityType: "User",
              entityId: user.id,
              metadata: { role: user.role },
            });
          });
          return {
            id: user.id,
            email: user.email,
            name: user.fullName,
            role: user.role,
            organizationId: user.organizationId,
          };
        });
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = (user as typeof user & { role?: string }).role;
        token.organizationId = (user as typeof user & { organizationId?: string }).organizationId;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = validRoles.includes(token.role as (typeof validRoles)[number])
          ? (token.role as (typeof validRoles)[number])
          : "COLLECTOR";
        session.user.organizationId = typeof token.organizationId === "string" ? token.organizationId : "";
      }
      return session;
    },
  },
});
