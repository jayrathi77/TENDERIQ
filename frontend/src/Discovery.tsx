import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { get } from "./client";

type Notice = {
  reference: string;
  title: string;
  issuer: string;
  deadline: string;
  url: string;
};

export function Discovery() {
  const [search, setSearch] = useState("");
  const { data, error, isPending, refetch } = useQuery<{
    configured: boolean;
    notices: Notice[];
  }>({
    queryKey: ["discovery"],
    queryFn: () => get("/discovery"),
    refetchInterval: 15 * 60 * 1000,
  });
  const keyword = search.trim().toLowerCase();
  const notices = data?.notices.filter(({ title, reference, issuer }) =>
    [title, reference, issuer].some((value) => value.toLowerCase().includes(keyword)),
  ) ?? [];

  return (
    <article>
      <h2>Tender discovery</h2>
      {isPending && <p role="status">Loading tender notices…</p>}
      {error && <p role="alert">{error.message} <button onClick={() => refetch()}>Retry</button></p>}
      {data && !data.configured && <p>An authorized tender feed has not been configured.</p>}
      {data?.configured && (
        <>
          <label>
            Search notices
            <input value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          {notices.length === 0 && <p>No matching open notices.</p>}
          <ul>
            {notices.slice(0, 10).map((notice) => (
              <li key={notice.url + notice.reference}>
                <a href={notice.url} target="_blank" rel="noopener noreferrer">{notice.title}</a>
                <div>{notice.issuer} · {notice.reference}</div>
                <small>Due {new Date(notice.deadline).toLocaleString("en-IN")}</small>
              </li>
            ))}
          </ul>
          {notices.length > 10 && <small>Showing 10 of {notices.length} notices. Search to narrow results.</small>}
        </>
      )}
    </article>
  );
}
