/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from "react";

type Status = {
  active: boolean;
  alreadyRequested: boolean;
  conflictRequestLocked?: boolean;
  conflictRequestLockedReason?: string | null;
  request: null | {
    conflictRequestId: string;
    status: string;
    requestedDate: string;
    requestedStartTime: string;
    requestedEndTime: string;
    priorityName: string;
  };
};
type Props = {
  bookingId: string;
  disabled?: boolean;
  onRequest: () => void;
};

export function ConflictRequestAvailability({
  bookingId,
  disabled = false,
  onRequest,
}: Props) {
  const [status, setStatus] = useState<Status>({
    active: false,
    alreadyRequested: false,
    conflictRequestLocked: false,
    conflictRequestLockedReason: null,
    request: null,
  });
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/user/conflict-requests/booking/${bookingId}/status`,
        { credentials: "include" },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.detail || "Unable to check request status.");
      setStatus(body);
    } finally {
      setLoading(false);
    }
  }, [bookingId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (status.conflictRequestLocked) {
    return (
      <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        <b>Conflict request unavailable</b>
        <p className="mt-1">
          {status.conflictRequestLockedReason ||
            "This interval was assigned through an approved conflict request and cannot be requested again."}
        </p>
      </div>
    );
  }

  if (status.alreadyRequested && status.request) {
    return (
      <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <b>Conflict request already created</b>
        <p className="mt-1">
          {status.request.requestedDate} · {status.request.requestedStartTime}{" "}
          to {status.request.requestedEndTime} · {status.request.priorityName}
        </p>
        <p className="mt-1">
          Status: {status.request.status.replaceAll("_", " ")}
        </p>
        <button
          type="button"
          disabled
          className="mt-3 w-full cursor-not-allowed rounded-lg bg-slate-400 px-4 py-3 font-bold text-white"
        >
          Request already created
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      disabled={disabled || loading}
      onClick={onRequest}
      className="mt-4 w-full rounded-lg bg-amber-600 px-4 py-3 font-bold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:bg-slate-400"
    >
      {loading ? "Checking request status..." : "Request occupied time"}
    </button>
  );
}
