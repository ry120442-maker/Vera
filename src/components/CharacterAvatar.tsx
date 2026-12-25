import { useState } from "react";
import { User } from "lucide-react";

interface CharacterAvatarProps {
  src: string;
  alt: string;
  name: string;
  className?: string;
  imgClassName?: string;
}

export function CharacterAvatar({
  src,
  alt,
  name,
  className = "",
  imgClassName = "",
}: CharacterAvatarProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-neutral-100 text-neutral-400 select-none ${className}`}
        aria-label={alt}
      >
        <User className="w-8 h-8 mb-1 opacity-50" strokeWidth={1.5} />
        <span className="text-xs font-medium text-neutral-500 truncate max-w-[85%] px-2">
          {name}
        </span>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-neutral-100 ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={`w-full h-full object-cover object-top ${imgClassName}`}
      />
    </div>
  );
}
