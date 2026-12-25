import { beforeEach, describe, expect, it, vi } from "vitest";

import { selectActiveLocation } from "./location";
import { selectActiveOrganization } from "./organization";

const organizationId = "11111111-1111-4111-8111-111111111111";
const locationId = "22222222-2222-4222-8222-222222222222";
const userId = "33333333-3333-4333-8333-333333333333";

const {
  cookiesMock,
  cookieGetMock,
  cookieSetMock,
  cookieDeleteMock,
  createClientMock,
  getUserMock,
  fromMock,
  membershipMaybeSingleMock,
  ownerMaybeSingleMock,
  getUserOrganizationsMock,
  getUserLocationsMock,
  revalidatePathMock,
  redirectMock,
} = vi.hoisted(() => ({
  cookiesMock: vi.fn(),
  cookieGetMock: vi.fn(),
  cookieSetMock: vi.fn(),
  cookieDeleteMock: vi.fn(),
  createClientMock: vi.fn(),
  getUserMock: vi.fn(),
  fromMock: vi.fn(),
  membershipMaybeSingleMock: vi.fn(),
  ownerMaybeSingleMock: vi.fn(),
  getUserOrganizationsMock: vi.fn(),
  getUserLocationsMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  redirectMock: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: cookiesMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/lib/organizations", () => ({
  getUserOrganizations: getUserOrganizationsMock,
  getUserLocations: getUserLocationsMock,
}));

describe("workspace navigation after context changes", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    cookieGetMock.mockImplementation((name: string) =>
      name === "dailyflow_active_organization" ? { value: organizationId } : undefined,
    );
    cookiesMock.mockResolvedValue({
      get: cookieGetMock,
      set: cookieSetMock,
      delete: cookieDeleteMock,
    });
    getUserMock.mockResolvedValue({ data: { user: { id: userId } } });

    const membershipQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: membershipMaybeSingleMock,
    };
    const ownerQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: ownerMaybeSingleMock,
    };
    fromMock.mockImplementation((table: string) =>
      table === "organization_members" ? membershipQuery : ownerQuery,
    );
    createClientMock.mockResolvedValue({
      auth: { getUser: getUserMock },
      from: fromMock,
    });

    getUserOrganizationsMock.mockResolvedValue([{ id: organizationId }]);
    getUserLocationsMock.mockResolvedValue([{ id: locationId }]);
    membershipMaybeSingleMock.mockResolvedValue({ data: { id: "membership-id" }, error: null });
    ownerMaybeSingleMock.mockResolvedValue({ data: null, error: null });
    redirectMock.mockImplementation((destination: string) => {
      throw new Error(`redirect:${destination}`);
    });
  });

  it("returns a member to the permission-aware workspace after changing location", async () => {
    const formData = new FormData();
    formData.set("locationId", locationId);

    await expect(selectActiveLocation(formData)).rejects.toThrow("redirect:/workspace");
    expect(cookieSetMock).toHaveBeenCalledWith(
      "dailyflow_active_location",
      locationId,
      expect.objectContaining({ httpOnly: true }),
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/", "layout");
  });

  it("returns a member to the permission-aware workspace after changing organization", async () => {
    const formData = new FormData();
    formData.set("organizationId", organizationId);

    await expect(selectActiveOrganization(formData)).rejects.toThrow("redirect:/workspace");
    expect(cookieSetMock).toHaveBeenCalledWith(
      "dailyflow_active_organization",
      organizationId,
      expect.objectContaining({ httpOnly: true }),
    );
    expect(cookieDeleteMock).toHaveBeenCalledWith("dailyflow_active_location");
  });
});
