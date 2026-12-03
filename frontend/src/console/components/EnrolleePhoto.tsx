import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { http } from "../../lib/http";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

// An enrollee's passport photo, or their initials when there is none. Photos are
// private, so they're fetched with the signed-in token rather than linked directly.
export function EnrolleePhoto({
  id,
  name,
  hasPhoto,
  className = "w-10 h-10 text-xs",
  openable = false,
}: {
  id: string;
  name: string;
  hasPhoto: boolean;
  className?: string;
  openable?: boolean; // click to see the full picture in a new tab
}) {
  const { data } = useQuery({
    queryKey: ["console", "enrollee-photo", id],
    queryFn: () => http.blob(`/enrollee/${encodeURIComponent(id)}/photo`),
    enabled: hasPhoto,
    staleTime: 5 * 60_000,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!data) return setUrl(null);
    const next = URL.createObjectURL(data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [data]);

  const box = `shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-[#2E324D]/10 text-[#2E324D] font-semibold ${className}`;
  if (!url) {
    return (
      <span className={box} aria-hidden>
        {initials(name)}
      </span>
    );
  }
  const picture = <img src={url} alt={`Photo of ${name}`} className="w-full h-full object-cover" />;
  return openable ? (
    <a href={url} target="_blank" rel="noreferrer" className={box} title="Open the full photo">
      {picture}
    </a>
  ) : (
    <span className={box}>{picture}</span>
  );
}
