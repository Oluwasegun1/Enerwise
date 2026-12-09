import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { getDb } from '../db/client';
import { UnauthorizedError } from '../errors';
import { authenticateUserCredentials } from '../services/auth-service';
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from './jwt-cookie';
import { revokeSession, validateAndTouchSession } from './sessions';

export {
  createEncodedSessionToken,
  decodeSessionIdFromToken,
  formatClearSessionCookieHeader,
  formatSessionSetCookieHeader,
  getAuthSecret,
  requireActorFromRequest,
  resolveActorFromRequest,
  SESSION_COOKIE_NAME,
} from './jwt-cookie';

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret:
    process.env.AUTH_SECRET?.trim() || 'enerwise-dev-only-auth-secret-change-in-production-2026',
  trustHost: true,
  session: {
    strategy: 'jwt',
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  cookies: {
    sessionToken: {
      name: SESSION_COOKIE_NAME,
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
  },
  providers: [
    Credentials({
      name: 'Email or Phone',
      credentials: {
        identifier: { label: 'Email or Phone', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        try {
          const result = await authenticateUserCredentials(getDb(), {
            identifier: credentials?.identifier,
            password: credentials?.password,
          });
          return {
            id: result.user.id,
            name: result.user.displayName,
            email: result.user.email ?? undefined,
            sessionId: result.sessionId,
          };
        } catch {
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const sessionId = (user as { sessionId?: string }).sessionId;
        if (sessionId) {
          token.sessionId = sessionId;
        }
      }
      return token;
    },
    async session({ session, token }) {
      const sessionId = typeof token.sessionId === 'string' ? token.sessionId : null;
      if (!sessionId) {
        throw new UnauthorizedError('Invalid session');
      }
      const actor = await validateAndTouchSession(getDb(), sessionId);
      if (!actor) {
        throw new UnauthorizedError('Session expired or revoked');
      }
      if (session.user) {
        session.user.id = actor.userId;
        session.user.name = actor.displayName;
        session.user.email = actor.email ?? '';
      }
      return session;
    },
  },
  events: {
    async signOut(message) {
      if ('token' in message && message.token) {
        const sessionId =
          typeof message.token.sessionId === 'string' ? message.token.sessionId : null;
        if (sessionId) {
          await revokeSession(getDb(), sessionId);
        }
      }
    },
  },
});
