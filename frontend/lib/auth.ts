export interface AuthUser {
  access_token: string;
  role: "reviewer" | "candidate";
  name: string;
  user_id: number;
  email?: string;
}

export function saveAuth(user: AuthUser) {
  localStorage.setItem("access_token", user.access_token);
  localStorage.setItem("role", user.role);
  localStorage.setItem("name", user.name);
  localStorage.setItem("user_id", String(user.user_id));
  if (user.email) localStorage.setItem("email", user.email);
}

export function getAuth(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem("access_token");
  const role = localStorage.getItem("role") as AuthUser["role"] | null;
  const name = localStorage.getItem("name");
  const user_id = localStorage.getItem("user_id");
  const email = localStorage.getItem("email") ?? undefined;
  if (!token || !role || !name || !user_id) return null;
  return { access_token: token, role, name, user_id: Number(user_id), email };
}

export function updateStoredUser(user: Omit<AuthUser, "access_token">) {
  localStorage.setItem("role", user.role);
  localStorage.setItem("name", user.name);
  localStorage.setItem("user_id", String(user.user_id));
  if (user.email) localStorage.setItem("email", user.email);
}

export function clearAuth() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("role");
  localStorage.removeItem("name");
  localStorage.removeItem("user_id");
  localStorage.removeItem("email");
}

export function getRole(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("role");
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("access_token");
}
