import { NextResponse } from "next/server";

export type MetaApiErrorKind =
  | "TOKEN_EXPIRED"
  | "MISSING_PERMISSION"
  | "RATE_LIMITED"
  | "UNSUPPORTED_METRIC"
  | "UPSTREAM_ERROR";

export interface ClassifiedMetaError {
  kind: MetaApiErrorKind;
  status: number;
  code: number | null;
  subcode: number | null;
  message: string;
  userMessage: string;
  retryable: boolean;
}

interface RawMetaErrorPayload {
  error?: {
    code?: unknown;
    error_subcode?: unknown;
    type?: unknown;
    message?: unknown;
  };
}

/**
 * Parses and classifies a Meta Graph API error payload into structured
 * categories so routes can return actionable HTTP statuses and messages.
 */
export function classifyMetaError(
  body: unknown,
  httpStatus?: number,
  fallbackMessage = "Failed to communicate with Instagram Graph API"
): ClassifiedMetaError {
  const errObj =
    body && typeof body === "object"
      ? (body as RawMetaErrorPayload).error
      : undefined;

  const code = typeof errObj?.code === "number" ? errObj.code : null;
  const subcode =
    typeof errObj?.error_subcode === "number" ? errObj.error_subcode : null;
  const rawMessage =
    typeof errObj?.message === "string" && errObj.message.trim()
      ? errObj.message.trim()
      : fallbackMessage;

  if (code === 190) {
    return {
      kind: "TOKEN_EXPIRED",
      status: 401,
      code,
      subcode,
      message: rawMessage,
      userMessage:
        "Your Instagram connection has expired. Please reconnect your account to continue.",
      retryable: false,
    };
  }

  if (code === 10 || code === 200) {
    return {
      kind: "MISSING_PERMISSION",
      status: 403,
      code,
      subcode,
      message: rawMessage,
      userMessage:
        "Missing Instagram insights permission (instagram_manage_insights). Please reconnect your account and grant insights access.",
      retryable: false,
    };
  }

  if (
    code === 4 ||
    code === 17 ||
    code === 32 ||
    code === 613 ||
    httpStatus === 429
  ) {
    return {
      kind: "RATE_LIMITED",
      status: 429,
      code,
      subcode,
      message: rawMessage,
      userMessage:
        "Instagram API rate limit reached. Please wait a moment and try again.",
      retryable: true,
    };
  }

  if (code === 100) {
    return {
      kind: "UNSUPPORTED_METRIC",
      status: 400,
      code,
      subcode,
      message: rawMessage,
      userMessage: rawMessage,
      retryable: false,
    };
  }

  return {
    kind: "UPSTREAM_ERROR",
    status: 502,
    code,
    subcode,
    message: rawMessage,
    userMessage: rawMessage,
    retryable: true,
  };
}

/**
 * Builds a consistent JSON NextResponse from a classified Meta API error.
 */
export function metaErrorResponse(err: ClassifiedMetaError): NextResponse {
  return NextResponse.json(
    {
      error: err.userMessage,
      errorCode: err.kind,
      metaCode: err.code,
      retryable: err.retryable,
    },
    { status: err.status }
  );
}
