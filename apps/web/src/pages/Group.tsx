import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router";
import { Empty } from "../components/bits";
import { Marquee } from "../components/Marquee";
import { errorMessage, api } from "../lib/api";
import { plural } from "../lib/format";
import { HistoryList } from "./Me";

export function GroupPage() {
  const { groupId = "" } = useParams();
  const history = useQuery({ queryKey: ["group", groupId], queryFn: () => api.groupHistory(groupId) });
  const rooms = history.data?.rooms ?? [];
  const first = rooms.at(-1);
  const people = [...new Set(rooms.flatMap((r) => r.memberNames))];

  return (
    <div className="page group">
      <Link to="/me" className="btn btn--quiet btn--sm">
        <ArrowLeft aria-hidden="true" /> Back to me
      </Link>
      {history.isLoading ? (
        <div className="skeleton" style={{ height: 320 }} />
      ) : history.isError ? (
        <Empty title="Couldn't load this crew">
          <p>{errorMessage(history.error)}</p>
        </Empty>
      ) : (
        <>
          <div className="group__head">
            <Marquee size="md" label="Crew history" text={`${rooms.length} rooms`} sub={people.join(" · ")} />
            <div>
              <h1 className="display group__title">{first?.name.replace(/, Round \d+$/, "") ?? "This crew"}</h1>
              <p className="hint">
                {plural(rooms.length, "room")} in this rematch chain · {plural(people.length, "person", "people")}
              </p>
            </div>
          </div>
          <HistoryList rooms={rooms} showGroupLinks={false} />
        </>
      )}
    </div>
  );
}
