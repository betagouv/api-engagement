import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/brevo", () => ({ default: { api: vi.fn() } }));
vi.mock("@/services/publisher", () => ({ publisherService: { findPublishers: vi.fn() } }));
vi.mock("@/services/user", () => ({ userService: { findUsers: vi.fn(), updateUser: vi.fn() } }));
vi.mock("@/error", () => ({ captureException: vi.fn() }));

import { captureException } from "@/error";
import type { BrevoContact } from "@/jobs/brevo/types";
import { syncContact } from "@/jobs/brevo/utils";
import Brevo from "@/services/brevo";
import { publisherService } from "@/services/publisher";
import { userService } from "@/services/user";
import type { UserRecord } from "@/types/user";

const brevoApi = vi.mocked(Brevo.api);

const user = {
  id: "user-1",
  firstname: "Benevolt",
  lastname: null,
  email: "communication@benevolt.fr",
  publishers: [],
  brevoContactId: 42,
  deletedAt: null,
} as unknown as UserRecord;

const buildContact = (contact: Partial<BrevoContact>) =>
  ({ id: 42, email: "ancien@benevolt.fr", attributes: { PRENOM: "Benevolt", EXT_ID: "user-1" }, ...contact }) as BrevoContact;

const mockBrevoContacts = (contacts: BrevoContact[]) => {
  brevoApi.mockImplementation(async (path: string, _body?: unknown, method?: string) => {
    if (method === "GET") {
      return { ok: true, data: { count: contacts.length, contacts } } as never;
    }
    return { ok: true, data: { id: 99 } } as never;
  });
};

describe("syncContact", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(userService.findUsers).mockResolvedValue([user]);
    vi.mocked(publisherService.findPublishers).mockResolvedValue([]);
  });

  it("met à jour l'email du contact existant quand l'email du compte a changé", async () => {
    mockBrevoContacts([buildContact({})]);

    const result = await syncContact();

    expect(brevoApi).toHaveBeenCalledWith("/contacts/42", { attributes: { EMAIL: "communication@benevolt.fr" }, ext_id: undefined }, "PUT");
    expect(brevoApi).not.toHaveBeenCalledWith("/contacts", expect.anything(), "POST");
    expect(result).toEqual({ created: 0, updated: 1, deleted: 0 });
    expect(captureException).not.toHaveBeenCalled();
  });

  it("retrouve le contact par EXT_ID quand brevoContactId est vide", async () => {
    vi.mocked(userService.findUsers).mockResolvedValue([{ ...user, brevoContactId: null }]);
    mockBrevoContacts([buildContact({ id: 7 })]);

    await syncContact();

    expect(brevoApi).toHaveBeenCalledWith("/contacts/7", expect.objectContaining({ attributes: { EMAIL: "communication@benevolt.fr" } }), "PUT");
  });

  it("garde le contact qui a déjà le nouvel email, sans écraser son email", async () => {
    mockBrevoContacts([buildContact({}), buildContact({ id: 50, email: "communication@benevolt.fr", attributes: { PRENOM: "Benevolt", EXT_ID: "" } })]);

    await syncContact();

    expect(brevoApi).toHaveBeenCalledWith("/contacts/50", { attributes: {}, ext_id: "user-1" }, "PUT");
    expect(brevoApi).not.toHaveBeenCalledWith("/contacts/42", expect.anything(), "PUT");
  });

  it("crée un contact quand aucun ne correspond ni par email ni par id", async () => {
    vi.mocked(userService.findUsers).mockResolvedValue([{ ...user, brevoContactId: null }]);
    mockBrevoContacts([buildContact({ id: 8, email: "autre@example.org", attributes: { EXT_ID: "user-2" } })]);

    const result = await syncContact();

    expect(brevoApi).toHaveBeenCalledWith("/contacts", expect.objectContaining({ email: "communication@benevolt.fr", ext_id: "user-1" }), "POST");
    expect(result.created).toBe(1);
  });
});
