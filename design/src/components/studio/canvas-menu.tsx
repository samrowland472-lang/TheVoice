import { useEffect } from "react";

export interface MenuItem {
  id: string;
  label: string;
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
  run: () => void;
  onHover?: () => void;
  onLeave?: () => void;
}

export function CanvasMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}) {
  useEffect(() => {
    const close = () => onClose();
    window.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [onClose]);

  const left = Math.min(x, window.innerWidth - 220);
  const top = Math.min(y, window.innerHeight - items.length * 24 - 12);

  return (
    <ul
      role="menu"
      className="fixed z-50 min-w-[160px] overflow-hidden rounded-[8px] border border-border bg-surface py-0.5 shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
      style={{ left, top }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            role="menuitem"
            disabled={item.disabled}
            className={`flex h-6 w-full items-center justify-between px-1.5 text-left text-[9px] ${
              item.disabled
                ? "cursor-not-allowed text-ink-faint"
                : item.danger
                  ? "text-alert hover:bg-alert/10"
                  : "text-ink hover:bg-surface-alt"
            }`}
            onMouseEnter={() => item.onHover?.()}
            onMouseLeave={() => item.onLeave?.()}
            onClick={() => {
              if (item.disabled) return;
              onClose();
              item.run();
            }}
          >
            <span>{item.label}</span>
            {item.hint && <span className="font-mono text-[8px] text-ink-faint">{item.hint}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
