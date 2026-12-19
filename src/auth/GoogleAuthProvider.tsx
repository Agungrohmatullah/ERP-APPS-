import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/userinfo';
const DRIVE_ABOUT_ENDPOINT =
  'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,permissionId,photoLink)';

export interface AuthUser {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  login: () => void;
  logout: () => void;
  isReady: boolean;
  isLoading: boolean;
  error: string | null;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export const GoogleAuthContext = createContext<AuthContextValue | null>(null);

function loadGisScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }
    if (window.google?.accounts?.oauth2) {
      resolve();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Gagal memuat Google Identity Services.')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener(
      'load',
      () => {
        script.dataset.loaded = 'true';
        resolve();
      },
      { once: true }
    );
    script.addEventListener(
      'error',
      () => reject(new Error('Gagal memuat Google Identity Services.')),
      { once: true }
    );
    document.head.appendChild(script);
  });
}

async function fetchUserProfile(accessToken: string): Promise<AuthUser> {
  const headers = { Authorization: `Bearer ${accessToken}` };

  const userinfoRes = await fetch(USERINFO_ENDPOINT, { headers });
  if (userinfoRes.ok) {
    const data = (await userinfoRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };
    if (data.sub) {
      return {
        sub: data.sub,
        email: data.email || '',
        name: data.name,
        picture: data.picture,
      };
    }
  }

  // Fallback for drive.appdata-only tokens where OIDC userinfo returns 401/403.
  if (userinfoRes.status === 401 || userinfoRes.status === 403 || !userinfoRes.ok) {
    const aboutRes = await fetch(DRIVE_ABOUT_ENDPOINT, { headers });
    if (aboutRes.ok) {
      const about = (await aboutRes.json()) as {
        user?: {
          permissionId?: string;
          emailAddress?: string;
          displayName?: string;
          photoLink?: string;
        };
      };
      if (about.user?.permissionId) {
        return {
          sub: about.user.permissionId,
          email: about.user.emailAddress || '',
          name: about.user.displayName,
          picture: about.user.photoLink,
        };
      }
    }
  }

  throw new Error('Tidak dapat membaca profil akun Google dari token.');
}

export const GoogleAuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  // Token and user live in React memory only — never persist to localStorage/sessionStorage.
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tokenClientRef = useRef<GoogleTokenClient | null>(null);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;

  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

  const initClient = useCallback((): GoogleTokenClient | null => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2 || !clientId) return null;

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_APPDATA_SCOPE,
      callback: async (response: GoogleTokenResponse) => {
        if (response.error || !response.access_token) {
          setError(
            response.error_description ||
              response.error ||
              'Login Google dibatalkan atau gagal.'
          );
          setIsLoading(false);
          return;
        }

        const accessToken = response.access_token;
        try {
          const profile = await fetchUserProfile(accessToken);
          setToken(accessToken);
          setUser(profile);
          setError(null);
        } catch (err) {
          setToken(null);
          setUser(null);
          setError(
            err instanceof Error
              ? err.message
              : 'Gagal memverifikasi akun Google.'
          );
        } finally {
          setIsLoading(false);
        }
      },
      error_callback: (err) => {
        setIsLoading(false);
        if (err?.type === 'popup_closed') {
          setError('Jendela login Google ditutup sebelum selesai.');
        } else {
          setError(err?.message || 'Gagal membuka jendela login Google.');
        }
      },
    });

    tokenClientRef.current = client;
    return client;
  }, [clientId]);

  useEffect(() => {
    let active = true;
    loadGisScript()
      .then(() => {
        if (!active) return;
        initClient();
        setIsReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Tidak dapat terhubung ke layanan login Google.'
        );
        setIsReady(true);
      });

    return () => {
      active = false;
    };
  }, [initClient]);

  const login = useCallback(() => {
    setError(null);
    if (!clientId) {
      setError('VITE_GOOGLE_CLIENT_ID belum dikonfigurasi pada environment.');
      return;
    }

    const client = tokenClientRef.current || initClient();
    if (!client) {
      setError('Layanan Google Sign-In belum siap. Coba muat ulang saat online.');
      return;
    }

    setIsLoading(true);
    client.requestAccessToken({ prompt: '' });
  }, [clientId, initClient]);

  const logout = useCallback(() => {
    const currentToken = tokenRef.current;
    setToken(null);
    setUser(null);
    setError(null);
    setIsLoading(false);

    if (currentToken && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(currentToken, () => {
        // Token revoked; in-memory state already cleared.
      });
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      login,
      logout,
      isReady,
      isLoading,
      error,
    }),
    [user, token, login, logout, isReady, isLoading, error]
  );

  return (
    <GoogleAuthContext.Provider value={value}>
      {children}
    </GoogleAuthContext.Provider>
  );
};
