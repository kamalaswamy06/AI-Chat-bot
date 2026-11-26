"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { LargeTitle, ListRow, ListSection, NavBar, Screen, TabBar } from "@/components/ios";
import { ErrorText, Spinner } from "@/components/ui";
import { api, ApiError, downloadCsv } from "@/lib/api";
import { useMe } from "@/lib/useMe";

type Row = {
  participant_code: string;
  group: string;
  consented: boolean;
  checkins: number;
  avg_screen: number | null;
  avg_study: number | null;
  devices: number;
  measured_days: number;
  chat_messages: number;
  joined: string;
};
type Stats = {
  participants: Row[];
  totals: Record<"participants" | "intervention" | "control" | "checkins" | "chat_messages" | "nudges_rated", number>;
};

const EXPORTS = [
  { table: "checkins", label: "Check-ins" },
  { table: "chat", label: "Chat Logs" },
  { table: "nudges", label: "Nudges" },
  { table: "notifications", label: "Notifications" },
  { table: "usage", label: "Measured Screen Time" },
  { table: "devices", label: "Devices" },
  { table: "events", label: "Event Log" },
];

const TOTALS = [
  ["participants", "Participants"],
  ["intervention", "Intervention"],
  ["control", "Control"],
  ["checkins", "Check-ins"],
  ["chat_messages", "Chat messages"],
  ["nudges_rated", "Nudges rated"],
] as const;

export default function ResearcherPage() {
  const { me } = useMe("admin");
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (me?.role === "admin")
      api<Stats>("/admin/stats")
        .then(setStats)
        .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn’t load"));
  }, [me]);

  async function exportTable(t: string) {
    setError("");
    try {
      await downloadCsv(t);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Export failed");
    }
  }

  return (
    <>
      <NavBar title="Overview" />
      <Screen className="!max-w-3xl">
        <LargeTitle title="Overview" eyebrow="Study">
          <p className="mt-0.5 text-[15px] text-label-2">Pseudonymised: emails and names are never shown or exported.</p>
        </LargeTitle>

        {!stats ? (
          <div className="flex justify-center pt-20">{error ? <ErrorText>{error}</ErrorText> : <Spinner />}</div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 px-4 sm:grid-cols-3">
              {TOTALS.map(([k, label]) => (
                <div key={k} className="rounded-[16px] bg-card p-4">
                  <div className="text-[13px] font-medium text-label-2">{label}</div>
                  <div className="title mt-1 text-[28px] tabular-nums">{stats.totals[k]}</div>
                </div>
              ))}
            </div>

            <ListSection header="Export data (CSV)" footer={error ? <span className="text-red">{error}</span> : "Opens in Excel, SPSS, R or Python."}>
              {EXPORTS.map((x) => (
                <ListRow key={x.table} icon={Download} label={x.label} tone="blue" onClick={() => exportTable(x.table)} />
              ))}
            </ListSection>

            <ListSection header={`Participants (${stats.participants.length})`}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-[15px]">
                  <thead className="text-[13px] text-label-2">
                    <tr className="hairline">
                      {["Code", "Group", "Joined", "Check-ins", "Devices", "Measured days", "Avg screen", "Avg study", "Chats"].map((h) => (
                        <th key={h} className="px-4 py-2.5 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {stats.participants.length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-label-2">
                          No participants yet.
                        </td>
                      </tr>
                    )}
                    {stats.participants.map((p) => (
                      <tr key={p.participant_code} className="hairline last:shadow-none">
                        <td className="px-4 py-2.5 font-mono">{p.participant_code}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[13px] font-medium ${
                              p.group === "intervention" ? "bg-label text-white" : "bg-fill text-label"
                            }`}
                          >
                            {p.group}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-label-2">{p.joined}</td>
                        <td className="px-4 py-2.5 tabular-nums">{p.checkins}</td>
                        <td className="px-4 py-2.5 tabular-nums">{p.devices}</td>
                        <td className="px-4 py-2.5 tabular-nums">{p.measured_days}</td>
                        <td className="px-4 py-2.5 tabular-nums">{p.avg_screen !== null ? `${p.avg_screen}h` : "–"}</td>
                        <td className="px-4 py-2.5 tabular-nums">{p.avg_study !== null ? `${p.avg_study}h` : "–"}</td>
                        <td className="px-4 py-2.5 tabular-nums">{p.chat_messages}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ListSection>
          </>
        )}
      </Screen>
      <TabBar admin />
    </>
  );
}
