export type AuthCookiePolicy = {
  secureCookie: boolean;
  sameSite: "lax" | "none";
};

export type AuthCookieEnvironment = {
  NODE_ENV?: string;
  AUTH_COOKIE_SECURE?: string;
  AUTH_COOKIE_SAME_SITE?: string;
  NEXT_PHASE?: string;
};
export function resolveAuthCookiePolicy(environment: AuthCookieEnvironment): AuthCookiePolicy {
  const secureCookie = environment.AUTH_COOKIE_SECURE !== "false";
  // `next build` evaluates this module with NODE_ENV=production while a local
  // .env may still hold development cookie settings. The runtime check below
  // still fails closed when the server actually starts, so only the build phase
  // is exempt (the same rule AUTH_SECRET follows).
  const building = environment.NEXT_PHASE === "phase-production-build";
  if (environment.NODE_ENV === "production" && !secureCookie && !building)
    throw new Error("AUTH_COOKIE_SECURE=false is not permitted in production.");

  const sameSite = secureCookie && environment.AUTH_COOKIE_SAME_SITE === "none" ? "none" : "lax";
  return { secureCookie, sameSite };
}

export function buildAuthCookieOverrides(policy: AuthCookiePolicy) {
  const securePrefix = policy.secureCookie ? "__Secure-" : "";
  const cookieOptions = {
    httpOnly: true,
    sameSite: policy.sameSite,
    path: "/",
    secure: policy.secureCookie,
  };

  return {
    sessionToken: {
      name: `${securePrefix}authjs.session-token`,
      options: cookieOptions,
    },
    callbackUrl: {
      name: `${securePrefix}authjs.callback-url`,
      options: cookieOptions,
    },
    csrfToken: {
      name: `${policy.secureCookie ? "__Host-" : ""}authjs.csrf-token`,
      options: cookieOptions,
    },
  };
}
