// One place that turns a failed write into a words key and a yes/no on whether trying again can work.
// Codes come from the server (server/api.ts ERROR_STATUS); anything else, including a dropped connection, is a retry.
import { ApiError } from "./api";

export interface ErrorInfo {
  /** Words key under `errors.` */
  key: string;
  /** True when the same request may succeed on a second try (network, server fault). */
  retry: boolean;
}

const BY_CODE: Record<string, string> = {
  frozen: "errors.signed",
  already_signed: "errors.signed",
  not_handed_over: "errors.notHandedOver",
  forbidden: "errors.forbidden",
  unknown_user: "errors.forbidden",
  not_revealable: "errors.forbidden",
  unknown_decision: "errors.notFound",
  unknown_option: "errors.optionGone",
  detail_required: "errors.detailRequired",
  invalid_detail: "errors.detailInvalid",
  unknown_record: "errors.detailInvalid",
  unexpected_detail: "errors.detailUnexpected",
  not_confirmed: "errors.notConfirmed",
  nothing_to_undo: "errors.nothingToUndo",
  none_eligible: "errors.noneEligible",
};

export const RETRYABLE: ErrorInfo = { key: "errors.retry", retry: true };

export function describeError(e: unknown): ErrorInfo {
  if (!(e instanceof ApiError) || e.status >= 500) return RETRYABLE;
  const key = BY_CODE[e.code];
  if (key) return { key, retry: false };
  // Any other 4xx: the server refused the request itself, so repeating it unchanged cannot work.
  return { key: "errors.invalid", retry: false };
}
