import { useState } from "react";
import { getInitials } from "../utils/biometrics";

interface AvatarProps {
  name: string;
  photoPath?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  tone?: "slate" | "cobalt" | "crimson";
}

const SIZE_MAP = {
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-xs",
  lg: "w-14 h-14 text-sm",
  xl: "w-20 h-20 text-lg",
};

const TONE_MAP = {
  slate: "bg-slate-100 text-slate-700 border-slate-200",
  cobalt: "bg-blue-50 text-blue-800 border-blue-200",
  crimson: "bg-red-50 text-red-800 border-red-200",
};

export function Avatar({ name, photoPath, size = "md", tone = "slate" }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  if (photoPath && !failed) {
    return (
      <img
        src={photoPath}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_MAP[size]} rounded-lg object-cover border border-slate-200 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} ${TONE_MAP[tone]} rounded-lg border flex items-center justify-center font-semibold shrink-0`}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  );
}
