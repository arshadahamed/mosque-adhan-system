"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface AccordionSectionProps {
  title: string;
  required?: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export function AccordionSection({ title, required, defaultOpen = false, children }: AccordionSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="bg-card text-card-foreground rounded-xl border border-border overflow-hidden transition-colors">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-muted/60 transition-colors cursor-pointer"
      >
        <span className="text-sm font-semibold text-foreground">
          {title}
          {required && <span className="text-red-500 ml-1">*</span>}
        </span>
        <ChevronDown
          size={16}
          className={cn("text-muted-foreground transition-transform duration-200", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="px-5 pb-5 pt-4 border-t border-border">
          {children}
        </div>
      )}
    </div>
  );
}
