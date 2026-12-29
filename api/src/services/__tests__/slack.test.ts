import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config", () => ({ SLACK_TOKEN: "xoxb-test" }));

import { postMessage, respondEphemeral } from "@/services/slack";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ json: async () => ({ ok: true }) });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe("postMessage", () => {
  it("only logs when no channel is configured for the environment", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    expect(await postMessage({ text: "hello" }, "")).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts to Slack when a token and a channel are set", async () => {
    await postMessage({ text: "hello" }, "C123");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).channel).toBe("C123");
  });
});

describe("respondEphemeral", () => {
  it.each(["https://hooks.slack.com/actions/team/action/token", "https://hooks.slack-gov.com/services/team/action/token?key=value"])(
    "publie la réponse éphémère vers %s sans suivre de redirection",
    async (responseUrl) => {
      await respondEphemeral(responseUrl, "Bonjour");

      expect(fetchMock).toHaveBeenCalledWith(
        new URL(responseUrl),
        expect.objectContaining({
          method: "POST",
          redirect: "error",
          body: JSON.stringify({ response_type: "ephemeral", replace_original: false, text: "Bonjour" }),
        })
      );
    }
  );

  it.each(["https://example.test/actions/team/action/token", "http://hooks.slack.com/actions/team/action/token", "https://hooks.slack.com:8443/actions/team/action/token"])(
    "refuse une destination hors des origines Slack autorisées (%s)",
    async (responseUrl) => {
      await expect(respondEphemeral(responseUrl, "Bonjour")).rejects.toThrow("Invalid Slack response URL");
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );
});
