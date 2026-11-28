import { describe, it, expect, vi, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";

const authService = { removeAdmin: vi.fn() };
vi.mock("../services/authService", () => ({ authService }));

const { useAuthStore } = await import("./authStore");

describe("authStore.removeAdmin", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    authService.removeAdmin.mockReset().mockResolvedValue({ error: null });
  });

  it("blocks removing yourself even if the email's letter case differs", async () => {
    const store = useAuthStore();
    store.user = { email: "me@gmail.com" };

    const result = await store.removeAdmin("Me@Gmail.com");

    expect(result.error).toBe("You cannot remove your own admin access");
    expect(authService.removeAdmin).not.toHaveBeenCalled();
  });

  it("removes another admin", async () => {
    const store = useAuthStore();
    store.user = { email: "me@gmail.com" };

    expect((await store.removeAdmin("other@gmail.com")).error).toBeNull();
    expect(authService.removeAdmin).toHaveBeenCalledWith("other@gmail.com");
  });
});
