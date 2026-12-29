import { cn } from "@/lib/utils";

/** Buttons below a picture of a screen, for choosing which screen it shows. */
export function PictureChoice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div role="group" aria-label="Screen in the picture" className="mt-3 flex flex-wrap gap-1.5">
      {options.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "h-11 cursor-pointer rounded-xl border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            value === id
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
