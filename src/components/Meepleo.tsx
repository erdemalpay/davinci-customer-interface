import { Lightbulb } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import bookUrl from "../assets/images/meepleo/book.webp";
import cardsUrl from "../assets/images/meepleo/cards.webp";
import cheerUrl from "../assets/images/meepleo/cheer.webp";
import dieUrl from "../assets/images/meepleo/die.webp";
import ideaUrl from "../assets/images/meepleo/idea.webp";
import pawnUrl from "../assets/images/meepleo/pawn.webp";
import playingArmUrl from "../assets/images/meepleo/playing-arm.webp";
import playingUrl from "../assets/images/meepleo/playing.webp";
import readingUrl from "../assets/images/meepleo/reading.webp";
import thinkingHandUrl from "../assets/images/meepleo/thinking-hand.webp";
import thinkingUrl from "../assets/images/meepleo/thinking.webp";
import writingHandUrl from "../assets/images/meepleo/writing-hand.webp";
import writingUrl from "../assets/images/meepleo/writing.webp";

export type MeepleoMood =
  "launcher" | "hello" | "thinking" | "talking" | "answer";

// Eyes are drawn over the picture so that they can blink and look around.
// [center x, center y, radius x, radius y, pupil x, pupil y]
type Eye = [number, number, number, number, number, number];

// Parts that move on their own. The class name is "meepleo-" plus the name.
interface Part {
  name: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Pose {
  url: string;
  width: number;
  height: number;
  pupil: number;
  eyes: Eye[];
  parts?: Part[];
}

const POSES: Record<string, Pose> = {
  book: {
    url: bookUrl,
    width: 502,
    height: 499,
    pupil: 18,
    eyes: [
      [240, 160, 40, 42, 251, 166],
      [341, 164, 39, 41, 331, 169],
    ],
  },
  thinking: {
    url: thinkingUrl,
    width: 226,
    height: 233,
    pupil: 10,
    eyes: [
      [74.5, 82, 23, 23.5, 81, 82],
      [138.5, 92.5, 23.5, 24, 132, 90],
    ],
    parts: [
      {
        name: "chin-hand",
        url: thinkingHandUrl,
        x: 43,
        y: 125,
        width: 47,
        height: 58,
      },
    ],
  },
  writing: {
    url: writingUrl,
    width: 229,
    height: 225,
    pupil: 10,
    eyes: [
      [102.5, 101, 23.5, 23, 113, 109],
      [163, 102, 22.5, 22.5, 154, 109.5],
    ],
    parts: [
      {
        name: "pencil-hand",
        url: writingHandUrl,
        x: 27,
        y: 107,
        width: 73,
        height: 87,
      },
    ],
  },
  reading: {
    url: readingUrl,
    width: 246,
    height: 219,
    pupil: 10,
    eyes: [
      [105.5, 90.5, 24, 23, 111, 98],
      [166.5, 95.5, 22, 23, 161, 101],
    ],
  },
  cards: {
    url: cardsUrl,
    width: 219,
    height: 217,
    pupil: 10,
    eyes: [
      [73.5, 90, 24, 23.5, 80, 95],
      [138, 91.5, 23.5, 24, 132, 96],
    ],
  },
  cheer: {
    url: cheerUrl,
    width: 316,
    height: 286,
    pupil: 13,
    eyes: [
      [117, 94, 26.5, 27.5, 120, 100],
      [189.5, 115.5, 29, 30, 180, 116],
    ],
  },
  playing: {
    url: playingUrl,
    width: 315,
    height: 266,
    pupil: 10,
    eyes: [
      [129, 97, 24.5, 24.5, 135, 105],
      [197.5, 109, 25, 24.5, 190, 114],
    ],
    parts: [
      { name: "die", url: dieUrl, x: 102, y: 160, width: 42, height: 42 },
      { name: "pawn", url: pawnUrl, x: 88, y: 184, width: 34, height: 45 },
      { name: "arm", url: playingArmUrl, x: 47, y: 123, width: 68, height: 57 },
    ],
  },
  idea: {
    url: ideaUrl,
    width: 250,
    height: 241,
    pupil: 10,
    eyes: [
      [95, 91, 23.5, 23.5, 101, 90.5],
      [160.5, 90.5, 23, 23, 154, 90.5],
    ],
  },
};

// What he does, in order, and for how long. He starts over at the end.
const ACTS: Record<MeepleoMood, [pose: string, ms: number][]> = {
  launcher: [
    ["cheer", 2000],
    ["thinking", 3000],
    ["cards", 5000],
    ["playing", 10000],
    ["idea", 4000],
  ],
  hello: [
    ["book", 4000],
    ["playing", 10000],
    ["cheer", 2000],
    ["cards", 5000],
  ],
  thinking: [
    ["thinking", 3000],
    ["writing", 2600],
    ["reading", 2600],
  ],
  talking: [["idea", 60000]],
  answer: [
    ["idea", 4000],
    ["playing", 10000],
    ["cheer", 2000],
    ["cards", 5000],
  ],
};

export function Meepleo({
  mood,
  isLookingDown = false,
  className = "",
}: {
  mood: MeepleoMood;
  isLookingDown?: boolean;
  className?: string;
}): JSX.Element {
  const [pose, setPose] = useState(ACTS[mood][0][0]);

  useEffect(() => {
    const acts = ACTS[mood];
    let timer: ReturnType<typeof setTimeout>;
    const play = (step: number) => {
      const [nextPose, ms] = acts[step];
      setPose(nextPose);
      timer = setTimeout(() => play((step + 1) % acts.length), ms);
    };
    play(0);
    return () => clearTimeout(timer);
  }, [mood]);

  // His eyes follow the finger or the mouse for a while, then go back to glancing around.
  const boxRef = useRef<HTMLDivElement>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const follow = (event: PointerEvent) => {
      const box = boxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height * 0.4);
      const distance = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, distance / 150);
      box.style.setProperty("--look-x", `${(dx / distance) * reach * 35}%`);
      box.style.setProperty("--look-y", `${(dy / distance) * reach * 30}%`);
      setIsFollowing(true);
      clearTimeout(timer);
      timer = setTimeout(() => setIsFollowing(false), 2500);
    };
    window.addEventListener("pointermove", follow);
    window.addEventListener("pointerdown", follow);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", follow);
      window.removeEventListener("pointerdown", follow);
    };
  }, []);

  // A poke makes him jump up and cheer for a moment.
  const [isPoked, setIsPoked] = useState(false);
  const pokeTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(pokeTimer.current), []);
  const poke = () => {
    setIsPoked(true);
    clearTimeout(pokeTimer.current);
    pokeTimer.current = setTimeout(() => setIsPoked(false), 1200);
  };
  const shownPose = isPoked ? "cheer" : pose;

  return (
    <div
      ref={boxRef}
      aria-hidden
      onPointerDown={poke}
      className={`relative aspect-square ${
        isFollowing ? "meepleo-following" : ""
      } ${isPoked ? "meepleo-poked" : ""} ${className}`}
    >
      {/* All poses stay mounted, so changing the pose never waits for an image. */}
      {Object.entries(POSES).map(
        ([name, { url, width, height, pupil, eyes, parts }]) => (
          <svg
            key={name}
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="xMidYMax meet"
            className={`meepleo meepleo-${name} absolute inset-0 w-full h-full overflow-visible ${
              name === shownPose ? "" : "hidden"
            }`}
          >
            <image href={url} width={width} height={height} />
            {eyes.map(([cx, cy, rx, ry, px, py], index) => {
              const clipId = `meepleo-${name}-eye-${index}`;
              return (
                <g key={clipId} clipPath={`url(#${clipId})`}>
                  <clipPath id={clipId}>
                    <ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
                  </clipPath>
                  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fff" />
                  <g
                    className={
                      isLookingDown ? "meepleo-look-down" : "meepleo-pupil"
                    }
                  >
                    <circle cx={px} cy={py} r={pupil} fill="#4A2415" />
                    <circle cx={px} cy={py} r={pupil * 0.62} fill="#140A07" />
                    <circle
                      cx={px - pupil * 0.3}
                      cy={py - pupil * 0.4}
                      r={pupil * 0.28}
                      fill="#fff"
                    />
                  </g>
                  <rect
                    className="meepleo-lid"
                    x={cx - rx}
                    y={cy - ry}
                    width={rx * 2}
                    height={ry * 2}
                    fill="#EBA93A"
                  />
                </g>
              );
            })}
            {parts?.map((part) => (
              <image
                key={part.name}
                href={part.url}
                x={part.x}
                y={part.y}
                width={part.width}
                height={part.height}
                className={`meepleo-${part.name}`}
              />
            ))}
            {name === "reading" && (
              <path
                className="meepleo-page"
                d="M141 146C158 130 192 120 229 118L226 96C192 98 158 110 141 128Z"
                fill="#FAF3E2"
                stroke="#2A1A10"
                strokeWidth={2}
              />
            )}
            {name === "idea" && mood === "talking" && (
              <g className="meepleo-mouth">
                <ellipse
                  cx={129}
                  cy={131}
                  rx={11}
                  ry={9}
                  fill="#5A1A12"
                  stroke="#2A1A10"
                  strokeWidth={2}
                />
                <ellipse cx={129} cy={136} rx={6} ry={3.5} fill="#E0705A" />
              </g>
            )}
            {name === "idea" && (
              <Lightbulb
                x={-12}
                y={-2}
                width={80}
                height={80}
                fill="#FFE27A"
                stroke="#2A1A10"
                strokeWidth={1.5}
                className="meepleo-bulb"
              />
            )}
          </svg>
        ),
      )}
    </div>
  );
}
