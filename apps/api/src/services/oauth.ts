import type { AppConfig } from "../schemas/env.js";
import type { OAuthProvider } from "../schemas/auth.js";

export interface OAuthUserProfile {
  provider: OAuthProvider;
  providerAccountId: string;
  email: string;
}

export interface OAuthExchangeInput {
  provider: OAuthProvider;
  code: string;
  codeVerifier: string;
  redirectUri: string;
  config: AppConfig;
}

export type OAuthExchanger = (
  input: OAuthExchangeInput,
) => Promise<OAuthUserProfile>;

export function buildOAuthAuthorizeUrl(params: {
  provider: OAuthProvider;
  state: string;
  codeChallenge: string;
  redirectUri: string;
  config: AppConfig;
}): string | null {
  const { provider, state, codeChallenge, redirectUri, config } = params;
  if (provider === "github") {
    if (!config.oauthGithubClientId) {
      return null;
    }
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", config.oauthGithubClientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", "read:user user:email");
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    return url.toString();
  }

  if (!config.oauthGoogleClientId) {
    return null;
  }
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", config.oauthGoogleClientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function defaultOAuthExchanger(
  input: OAuthExchangeInput,
): Promise<OAuthUserProfile> {
  const { provider, code, codeVerifier, redirectUri, config } = input;
  if (provider === "github") {
    if (!config.oauthGithubClientId || !config.oauthGithubClientSecret) {
      throw new Error("GitHub OAuth is not configured");
    }
    const tokenRes = await fetch(
      "https://github.com/login/oauth/access_token",
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: config.oauthGithubClientId,
          client_secret: config.oauthGithubClientSecret,
          code,
          redirect_uri: redirectUri,
          code_verifier: codeVerifier,
        }),
      },
    );
    if (!tokenRes.ok) {
      throw new Error("GitHub token exchange failed");
    }
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new Error("Missing GitHub access token");
    }
    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: "application/vnd.github+json",
      },
    });
    if (!userRes.ok) {
      throw new Error("GitHub user fetch failed");
    }
    const userJson = (await userRes.json()) as {
      id: number | string;
      email?: string | null;
    };
    let email = userJson.email ?? null;
    if (!email) {
      const emailsRes = await fetch("https://api.github.com/user/emails", {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: "application/vnd.github+json",
        },
      });
      if (emailsRes.ok) {
        const emails = (await emailsRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        const primary =
          emails.find((e) => e.primary && e.verified) ??
          emails.find((e) => e.verified) ??
          emails[0];
        email = primary?.email ?? null;
      }
    }
    if (!email) {
      throw new Error("GitHub account has no accessible email");
    }
    return {
      provider: "github",
      providerAccountId: String(userJson.id),
      email: email.toLowerCase(),
    };
  }

  if (!config.oauthGoogleClientId || !config.oauthGoogleClientSecret) {
    throw new Error("Google OAuth is not configured");
  }
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.oauthGoogleClientId,
      client_secret: config.oauthGoogleClientSecret,
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) {
    throw new Error("Google token exchange failed");
  }
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error("Missing Google access token");
  }
  const userRes = await fetch(
    "https://www.googleapis.com/oauth2/v2/userinfo",
    {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    },
  );
  if (!userRes.ok) {
    throw new Error("Google userinfo fetch failed");
  }
  const userJson = (await userRes.json()) as { id?: string; email?: string };
  if (!userJson.id || !userJson.email) {
    throw new Error("Google account missing id or email");
  }
  return {
    provider: "google",
    providerAccountId: userJson.id,
    email: userJson.email.toLowerCase(),
  };
}
