import { createContext } from "react";
import type { Session, User } from "@supabase/supabase-js";

export type AppRole =
  | "super_admin"
  | "admin"
  | "pharmacy"
  | "clinical"
  | "hr"
  | "billing"
  | "staff"
  | "pending";

export type AuthContextValue = {
  session: Session | null;
  user: User | null;
  roles: AppRole[];
  isStaff: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  hasAnyRole: (allowed: AppRole[]) => boolean;
  phiAcknowledgedAt: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

// Keep identity separate from refreshable components and hooks so an existing
// provider and a refreshed consumer always use the same context object.
export const AuthContext = createContext<AuthContextValue | undefined>(undefined);