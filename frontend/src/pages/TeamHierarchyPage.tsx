/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Users } from "lucide-react";

type Person = {
  userId: string;
  fullName: string;
  email: string;
  assignmentLevel: "PRIMARY" | "SECONDARY" | "TERTIARY" | null;
  isCurrentUser: boolean;
};
type Team = {
  practiceId: string;
  practiceName: string;
  streamId: string;
  streamName: string;
  currentUserLevel: Person["assignmentLevel"];
  primary: Person | null;
  secondary: Person | null;
  tertiary: Person | null;
  members: Person[];
  memberCount: number;
};

async function readJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || `HTTP ${response.status}`);
  return body;
}
function levelLabel(level: Person["assignmentLevel"]) {
  if (!level) return "Default User";
  return `${level.charAt(0)}${level.slice(1).toLowerCase()} member`;
}
function personCard(label: string, person: Person | null, color: string) {
  return (
    <div className={`rounded-xl border p-4 ${color}`}>
      <p className="text-xs font-bold uppercase tracking-wide">{label}</p>
      {person ? (
        <>
          <p className="mt-2 font-bold text-slate-950">{person.fullName}</p>
          <p className="mt-1 break-all text-sm text-slate-600">
            {person.email}
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm font-semibold text-slate-600">
          Not assigned
        </p>
      )}
    </div>
  );
}

export function TeamHierarchyPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const body = await readJson(
        await fetch("/api/user/team-hierarchy", { credentials: "include" }),
      );
      setTeams(body.teams || []);
      setError("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load team hierarchy.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section>
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-blue-700 p-3 text-white">
          <Users className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-slate-950">
            My Team Hierarchy
          </h1>
          <p className="mt-1 text-slate-600">
            View the Primary, Secondary and Tertiary contacts for every Practice
            and Stream assigned to you.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          {error}
        </div>
      )}
      {loading && (
        <div className="mt-5 rounded-xl border bg-white p-8 text-center">
          Loading team hierarchy...
        </div>
      )}
      {!loading && teams.length === 0 && (
        <div className="mt-5 rounded-xl border bg-white p-8 text-center text-slate-600">
          No Practice and Stream assignment is available for this account.
        </div>
      )}

      <div className="mt-6 space-y-6">
        {teams.map((team) => (
          <article
            key={`${team.practiceId}:${team.streamId}`}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-950">
                  {team.practiceName} / {team.streamName}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {team.memberCount} active member(s)
                </p>
              </div>
              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
                Your role: {levelLabel(team.currentUserLevel)}
              </span>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-3">
              {personCard(
                "Primary",
                team.primary,
                "border-emerald-200 bg-emerald-50",
              )}
              {personCard(
                "Secondary",
                team.secondary,
                "border-blue-200 bg-blue-50",
              )}
              {personCard(
                "Tertiary",
                team.tertiary,
                "border-violet-200 bg-violet-50",
              )}
            </div>

            <div className="mt-5 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2 border-b bg-slate-50 px-4 py-3">
                <ShieldCheck className="h-5 w-5 text-blue-700" />
                <h3 className="font-bold text-slate-950">All team members</h3>
              </div>
              <div className="divide-y">
                {team.members.map((member) => (
                  <div
                    key={member.userId}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-950">
                        {member.fullName} {member.isCurrentUser ? "(You)" : ""}
                      </p>
                      <p className="text-sm text-slate-600">{member.email}</p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                      {levelLabel(member.assignmentLevel)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
