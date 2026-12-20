"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { shortDate } from "@/lib/format";
import {
  CENTER,
  findMark,
  grooveRadius,
  GROOVE_GAP,
  markAngle,
  stepMark,
  TOP_GAP,
  type Mark,
  type Step,
  type WeekDay,
} from "@/lib/week";
import { usePlayer } from "./Player";

// Wider than the disc, to fit the hour labels beside it at phone sizes.
const VIEW = { x: -100, y: -30, width: 1200, height: 1060 };
const LABEL_RADIUS = grooveRadius(6) - GROOVE_GAP * 1.4;

const KEYS: Record<string, Step> = {
  ArrowLeft: "earlier",
  ArrowRight: "later",
  ArrowUp: "olderDay",
  ArrowDown: "newerDay",
};

const HOURS = [
  { label: "midnight", angle: 0, anchor: "middle" },
  { label: "6 am", angle: markAngle(6 * 60), anchor: "start" },
  { label: "noon", angle: markAngle(12 * 60), anchor: "middle" },
  { label: "6 pm", angle: markAngle(18 * 60), anchor: "end" },
] as const;

function at(radius: number, angle: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: CENTER + radius * Math.sin(rad), y: CENTER - radius * Math.cos(rad) };
}

function arc(radius: number, from: number, sweep: number) {
  const a = at(radius, from);
  const b = at(radius, from + sweep);
  return `M ${a.x} ${a.y} A ${radius} ${radius} 0 ${sweep > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

const describe = (m: Mark) => `${m.name}${m.artist ? ` by ${m.artist}` : ""}, ${m.when}`;

/**
 * The week as a record. Pointing at a play shows it and lights every other play of that song;
 * clicking keeps it and plays it. The disc stays still, so it can be pointed at.
 */
export function WeekRecord({ days }: { days: WeekDay[] }) {
  const player = usePlayer();
  const marks = days.flatMap((d) => d.marks);
  const [hovered, setHovered] = useState<Mark | null>(null);
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const [announced, setAnnounced] = useState("");
  const touch = useRef(false);

  // The latest play until another is chosen.
  const pinned = marks.find((m) => m.key === pinnedKey) ?? marks.at(-1) ?? null;
  const shown = hovered ?? pinned;
  const isThis = !!shown && player.trackId === shown.trackId;
  const status = isThis ? player.status : "idle";
  const action = status === "connecting" ? "Starting" : status === "playing" ? "Pause" : status === "paused" ? "Resume" : "Play";

  function playOrToggle(m: Mark) {
    if (player.trackId === m.trackId && (player.status === "playing" || player.status === "paused")) void player.toggle();
    else if (player.status !== "connecting") void player.play(m.trackId, m.previewUrl);
  }

  function markUnder(e: PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = VIEW.width / rect.width;
    return findMark(days, VIEW.x + (e.clientX - rect.left) * scale, VIEW.y + (e.clientY - rect.top) * scale);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!pinned) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      playOrToggle(pinned);
      return;
    }
    const step = KEYS[e.key];
    if (!step) return;
    e.preventDefault();
    const next = stepMark(days, pinned, step);
    setHovered(null);
    setPinnedKey(next.key);
    setAnnounced(describe(next));
  }

  return (
    <figure className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <div
        tabIndex={0}
        role="group"
        aria-label="Your last seven days as a record. Left and right arrows move between plays, up and down between days, Enter plays."
        onKeyDown={onKeyDown}
        className="rounded-lg"
      >
        <svg
          viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}
          className={`block w-full touch-manipulation select-none ${hovered ? "cursor-pointer" : ""}`}
          aria-hidden="true"
          onPointerDown={(e) => (touch.current = e.pointerType === "touch")}
          onPointerMove={(e) => e.pointerType !== "touch" && setHovered(markUnder(e))}
          onPointerLeave={() => setHovered(null)}
          onClick={(e) => {
            const m = markUnder(e);
            if (!m) return;
            setPinnedKey(m.key);
            // A finger covers what it taps, so touch only selects; the button below plays.
            if (!touch.current) playOrToggle(m);
          }}
        >
          {days.map((d, i) => (
            <g key={d.ymd}>
              <path d={arc(grooveRadius(i), TOP_GAP / 2, 360 - TOP_GAP)} fill="none" className="stroke-line" />
              <text
                x={CENTER}
                y={CENTER - grooveRadius(i)}
                textAnchor="middle"
                dominantBaseline="central"
                className={`text-[22px] max-sm:text-[30px] ${i === days.length - 1 ? "fill-ink" : "fill-soft"}`}
              >
                {i === days.length - 1 ? "Today" : shortDate(d.ymd)}
              </text>
              {d.marks.map((m) => (
                <path
                  key={m.key}
                  d={arc(grooveRadius(i), m.angle, m.sweep)}
                  fill="none"
                  strokeWidth={m.key === shown?.key ? 36 : 24}
                  className={m.trackId === shown?.trackId ? "stroke-accent" : "stroke-ink/55"}
                />
              ))}
            </g>
          ))}

          {HOURS.map((h) => (
            <text
              key={h.label}
              {...at(grooveRadius(0) + 30, h.angle)}
              textAnchor={h.anchor}
              dominantBaseline="central"
              className="fill-soft text-[22px] max-sm:text-[32px]"
            >
              {h.label}
            </text>
          ))}

          <g className="week-label" data-playing={status === "playing"}>
            <circle cx={CENTER} cy={CENTER} r={LABEL_RADIUS} className="fill-accent" />
            {shown?.imageUrl ? (
              <image
                href={shown.imageUrl}
                x={CENTER - LABEL_RADIUS}
                y={CENTER - LABEL_RADIUS}
                width={LABEL_RADIUS * 2}
                height={LABEL_RADIUS * 2}
                preserveAspectRatio="xMidYMid slice"
                style={{ clipPath: "circle(50%)" }}
              />
            ) : null}
            <circle cx={CENTER} cy={CENTER} r={8} fill="#000" />
          </g>
        </svg>
      </div>

      {shown ? (
        <figcaption className="flex items-center gap-5">
          <button
            type="button"
            disabled={status === "connecting"}
            onClick={() => playOrToggle(shown)}
            className="border-accent text-accent hover:bg-accent shrink-0 cursor-pointer rounded-full border px-5 py-2 transition-colors hover:text-black disabled:opacity-60"
            aria-label={`${action} ${shown.name}`}
          >
            {action}
          </button>
          <div className="min-w-0">
            <p className="truncate text-lg">
              {shown.name}
              {shown.artist ? <span className="text-soft"> by {shown.artist}</span> : null}
            </p>
            <p className="text-soft text-[0.9375rem]">{shown.when}</p>
            {isThis && player.message ? (
              <p className="text-soft mt-1 text-[0.9375rem]" role="status">
                {player.message}{" "}
                <a
                  className="text-ink underline underline-offset-2"
                  href={`https://open.spotify.com/track/${shown.trackId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Spotify
                </a>
              </p>
            ) : null}
          </div>
        </figcaption>
      ) : (
        <figcaption className="text-soft text-center">Nothing played in the last seven days.</figcaption>
      )}

      <p className="sr-only" aria-live="polite">
        {announced}
      </p>
      <div className="sr-only">
        <table>
          <caption>Plays in the last seven days</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Plays</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.ymd}>
                <th scope="row">{shortDate(d.ymd)}</th>
                <td>{d.marks.map(describe).join("; ") || "None"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
