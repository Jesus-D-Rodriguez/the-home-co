import { Icon } from "./Icon";

interface QuantityStepperProps {
  value: number;
  onChange: (next: number) => void;
  max?: number;
  min?: number;
  disabled?: boolean;
  size?: "sm" | "md";
  label?: string;
}

export function QuantityStepper({
  value,
  onChange,
  max = 99,
  min = 1,
  disabled = false,
  size = "md",
  label = "Quantity",
}: QuantityStepperProps) {
  const dimensions = size === "sm" ? "h-7 w-7" : "h-9 w-9";

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-md border border-line bg-surfaceLow ${
        size === "sm" ? "p-1" : "p-1.5"
      }`}
    >
      <button
        type="button"
        aria-label={`Decrease ${label.toLowerCase()}`}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        className={`${dimensions} inline-flex items-center justify-center rounded-sm bg-white text-ink transition-colors duration-120 hover:bg-surfaceContainer disabled:cursor-not-allowed disabled:opacity-40`}
      >
        <Icon name="minus" size={14} />
      </button>
      <span
        aria-live="polite"
        className={`w-7 text-center font-mono tabular-nums text-ink ${
          size === "sm" ? "text-mono-sm" : "text-mono"
        }`}
      >
        {value}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label.toLowerCase()}`}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        className={`${dimensions} inline-flex items-center justify-center rounded-sm bg-white text-ink transition-colors duration-120 hover:bg-surfaceContainer disabled:cursor-not-allowed disabled:opacity-40`}
      >
        <Icon name="plus" size={14} />
      </button>
    </div>
  );
}
