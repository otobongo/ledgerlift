import { ApiError } from "./api";
import { describeError } from "./errors";

describe("describeError", () => {
  it.each([
    ["frozen", 409, "errors.signed"],
    ["already_signed", 409, "errors.signed"],
    ["not_handed_over", 409, "errors.notHandedOver"],
    ["forbidden", 403, "errors.forbidden"],
    ["unknown_user", 403, "errors.forbidden"],
    ["unknown_decision", 404, "errors.notFound"],
    ["detail_required", 422, "errors.detailRequired"],
    ["invalid_detail", 422, "errors.detailInvalid"],
    ["unknown_record", 422, "errors.detailInvalid"],
    ["unexpected_detail", 422, "errors.detailUnexpected"],
    ["unknown_option", 422, "errors.optionGone"],
    ["not_confirmed", 422, "errors.notConfirmed"],
    ["nothing_to_undo", 409, "errors.nothingToUndo"],
    ["none_eligible", 409, "errors.noneEligible"],
  ])("maps %s (%i) to %s without a retry", (code, status, key) => {
    expect(describeError(new ApiError(status, code))).toEqual({ key, retry: false });
  });

  it("treats any other 422 or 400 as invalid input, not retryable", () => {
    expect(describeError(new ApiError(422, "something_new"))).toEqual({ key: "errors.invalid", retry: false });
    expect(describeError(new ApiError(400, "invalid_body"))).toEqual({ key: "errors.invalid", retry: false });
  });

  it("offers a retry for 5xx and for network failures", () => {
    expect(describeError(new ApiError(500, "server_error"))).toEqual({ key: "errors.retry", retry: true });
    expect(describeError(new ApiError(503, "data_file_missing"))).toEqual({ key: "errors.retry", retry: true });
    expect(describeError(new TypeError("Failed to fetch"))).toEqual({ key: "errors.retry", retry: true });
    expect(describeError(undefined)).toEqual({ key: "errors.retry", retry: true });
  });
});
