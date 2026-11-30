import * as React from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "@/hooks/authContext";
import { AuthProvider, useAuth } from "@/hooks/useAuth";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      getSession: vi.fn(async () => ({ data: { session: null } })),
    },
  },
}));

afterEach(() => {
  vi.doUnmock("@/hooks/authContext");
  vi.doUnmock("react");
});

describe("auth context identity", () => {
  it("connects an existing provider to a refreshed hook module", async () => {
    // Simulate re-evaluating the component/hook module while the context-only
    // dependency stays cached, as it does during a component hot update.
    vi.resetModules();
    vi.doMock("react", () => React);
    vi.doMock("@/hooks/authContext", () => ({ AuthContext }));
    const refreshed = await import("@/hooks/useAuth");
    let observed: ReturnType<typeof useAuth> | undefined;
    function Consumer() {
      observed = refreshed.useAuth();
      return null;
    }
    const container = document.createElement("div");
    const root = createRoot(container);
    try {
      await React.act(async () => {
        root.render(<AuthProvider><Consumer /></AuthProvider>);
      });
      expect(observed?.loading).toBe(false);
      expect(observed?.user).toBeNull();
      expect(observed?.session).toBeNull();
    } finally {
      await React.act(async () => root.unmount());
    }
  });
});