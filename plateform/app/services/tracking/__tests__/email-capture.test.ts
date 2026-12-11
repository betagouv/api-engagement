import { beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.fn();
vi.mock("../index", () => ({ track: (...args: unknown[]) => track(...args) }));

const { trackEmailCaptureFailed, trackEmailCaptureSkipped, trackEmailCaptureSubmitted, trackEmailCaptureViewed, trackMissionHeartClicked } = await import("../events");

describe("mission_heart.clicked", () => {
  beforeEach(() => track.mockClear());

  it("résultats : heart_location, mission, annonceur et rang", () => {
    trackMissionHeartClicked({ heartLocation: "results_map", missionId: "m1", publisherId: "p1", rank: 4 });
    expect(track).toHaveBeenCalledWith("mission_heart.clicked", { heart_location: "results_map", mission_id: "m1", publisher_id: "p1", rank: 4 });
  });

  it("landing : heart_location = nom de la landing, sans annonceur ni rang", () => {
    trackMissionHeartClicked({ heartLocation: "landing_accompagnateurs", missionId: "m1" });
    expect(track).toHaveBeenCalledWith("mission_heart.clicked", {
      heart_location: "landing_accompagnateurs",
      mission_id: "m1",
      publisher_id: undefined,
      rank: undefined,
    });
  });
});

describe("email_capture.*", () => {
  beforeEach(() => track.mockClear());

  it("quiz : recopie quiz_version et completion_type", () => {
    trackEmailCaptureViewed({ signupSource: "quiz", completionType: "shortcut" });
    expect(track).toHaveBeenCalledWith("email_capture.viewed", { signup_source: "quiz", quiz_version: expect.any(String), completion_type: "shortcut" });
  });

  it("save_mission : propriétés de la mission, rank et publisher_id optionnels", () => {
    trackEmailCaptureSubmitted({ signupSource: "save_mission", missionId: "m1", publisherId: "p1", rank: 3, entrySource: "results_card" });
    expect(track).toHaveBeenCalledWith("email_capture.submitted", { signup_source: "save_mission", mission_id: "m1", publisher_id: "p1", rank: 3, entry_source: "results_card" });
  });

  it("save_mission : heart_location recopié sur viewed", () => {
    trackEmailCaptureViewed({ signupSource: "save_mission", missionId: "m1", publisherId: "p1", rank: 3, entrySource: "results_card", heartLocation: "results_list" });
    expect(track).toHaveBeenCalledWith("email_capture.viewed", {
      signup_source: "save_mission",
      mission_id: "m1",
      publisher_id: "p1",
      rank: 3,
      entry_source: "results_card",
      heart_location: "results_list",
    });
  });

  it("result_list : seulement signup_source", () => {
    trackEmailCaptureSubmitted({ signupSource: "result_list" });
    expect(track).toHaveBeenCalledWith("email_capture.submitted", { signup_source: "result_list" });
  });

  it("failed : signup_source + error_type", () => {
    trackEmailCaptureFailed({ signupSource: "result_list", errorType: "api_error" });
    expect(track).toHaveBeenCalledWith("email_capture.failed", { signup_source: "result_list", error_type: "api_error" });
  });

  it("failed depuis la modale d'une mission : mission_id + heart_location", () => {
    trackEmailCaptureFailed({ signupSource: "save_mission", errorType: "invalid_format", missionId: "m1", heartLocation: "missions_list" });
    expect(track).toHaveBeenCalledWith("email_capture.failed", { signup_source: "save_mission", error_type: "invalid_format", mission_id: "m1", heart_location: "missions_list" });
  });

  it("skipped : heart_location pour save_mission", () => {
    trackEmailCaptureSkipped({ signupSource: "save_mission", missionId: "m1", heartLocation: "results_map" }, "close");
    expect(track).toHaveBeenCalledWith("email_capture.skipped", { signup_source: "save_mission", skip_method: "close", mission_id: "m1", heart_location: "results_map" });
  });

  it("skipped : propriétés selon la source", () => {
    trackEmailCaptureSkipped({ signupSource: "save_mission", missionId: "m1", rank: 2 }, "close");
    expect(track).toHaveBeenLastCalledWith("email_capture.skipped", { signup_source: "save_mission", skip_method: "close", mission_id: "m1" });
    trackEmailCaptureSkipped({ signupSource: "quiz", completionType: "full" }, "continue_without_email");
    expect(track).toHaveBeenLastCalledWith("email_capture.skipped", {
      signup_source: "quiz",
      skip_method: "continue_without_email",
      quiz_version: expect.any(String),
      completion_type: "full",
    });
  });
});
