import Keycloak from "keycloak-js";
import { request } from "@/network/request.mjs";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type AuthContextValue = {
  configured: boolean;
  authenticated: boolean;
  loading: boolean;
  displayName: string | null;
  error: string | null;
  signIn: (locale: string) => void;
  register: (locale: string, path: string) => void;
  updateAccount: (
    action:
      "UPDATE_PROFILE" | "UPDATE_PASSWORD" | "UPDATE_EMAIL" | "VERIFY_EMAIL" | "CONFIGURE_TOTP",
    locale: string,
  ) => void;
  actionStatus: "success" | "cancelled" | "error" | null;
  getTwoFactorStatus: () => Promise<boolean>;
  signOut: () => void;
  getAccessToken: () => Promise<string>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const keycloakUrl = import.meta.env.VITE_KEYCLOAK_URL;
const keycloakRealm = import.meta.env.VITE_KEYCLOAK_REALM;
const keycloakClientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID;
const configured = Boolean(keycloakUrl && keycloakRealm && keycloakClientId);
const keycloak = configured
  ? new Keycloak({
      url: new URL(keycloakUrl, window.location.origin).href.replace(/\/$/, ""),
      realm: keycloakRealm,
      clientId: keycloakClientId,
    })
  : null;
let initialization: Promise<boolean> | undefined;

export function KeycloakProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(configured);
  const [authenticated, setAuthenticated] = useState(false);
  const [actionStatus, setActionStatus] = useState<"success" | "cancelled" | "error" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!keycloak) return;
    let active = true;

    const client = keycloak;
    client.onActionUpdate = (status) => {
      if (active) setActionStatus(status);
    };
    client.onAuthLogout = () => {
      if (active) setAuthenticated(false);
    };
    client.onAuthRefreshError = () => {
      client.clearToken();
    };
    initialization ??= keycloak.init({
      onLoad: "check-sso",
      pkceMethod: "S256",
      checkLoginIframe: false,
      silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
    });

    initialization
      .then((isAuthenticated) => {
        if (active) {
          setAuthenticated(isAuthenticated);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setError("Unable to connect to the identity service. Please try again.");
          setLoading(false);
        }
      });

    return () => {
      active = false;
      client.onActionUpdate = undefined;
      client.onAuthLogout = undefined;
      client.onAuthRefreshError = undefined;
    };
  }, []);

  const signIn = useCallback((locale: string) => {
    void keycloak
      ?.login({
        locale,
        redirectUri: window.location.origin + window.location.pathname + window.location.search,
      })
      .catch(() => setError("identity"));
  }, []);

  const register = useCallback((locale: string, path: string) => {
    void keycloak
      ?.register({ locale, redirectUri: new URL(path, window.location.origin).href })
      .catch(() => setError("identity"));
  }, []);

  const signOut = useCallback(() => {
    void keycloak?.logout({ redirectUri: window.location.origin });
  }, []);

  const getAccessToken = useCallback(async () => {
    if (!keycloak?.authenticated) throw new Error("Authentication is required.");
    await keycloak.updateToken(30);
    if (!keycloak.token) throw new Error("The identity service did not return an access token.");
    return keycloak.token;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      authenticated,
      loading,
      displayName: keycloak?.tokenParsed?.name ?? keycloak?.tokenParsed?.preferred_username ?? null,
      error,
      actionStatus,
      getTwoFactorStatus: async () => {
        const response = await request(
          `${keycloak!.authServerUrl}/realms/${encodeURIComponent(keycloak!.realm!)}/account/credentials?type=otp`,
          { headers: { Accept: "application/json" } },
          { getAccessToken },
        );
        if (!response.ok) throw new Error("Credential status unavailable");
        const groups = (await response.json()) as {
          type: string;
          userCredentialMetadatas?: unknown[];
        }[];
        const otp = groups.find((group) => group.type === "otp");
        if (!otp || !Array.isArray(otp.userCredentialMetadatas))
          throw new Error("Credential status unavailable");
        return otp.userCredentialMetadatas.length > 0;
      },
      register,
      updateAccount: (action, locale) => {
        void keycloak
          ?.login({
            action,
            locale,
            redirectUri: window.location.origin + window.location.pathname + window.location.search,
          })
          .catch(() => setError("identity"));
      },
      signIn,
      signOut,
      getAccessToken,
    }),
    [actionStatus, authenticated, error, getAccessToken, loading, register, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside KeycloakProvider.");
  return context;
}
