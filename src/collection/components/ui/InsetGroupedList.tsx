
import React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export function InsetGroupedSection({
  title,
  footer,
  children,
  className
}: {
  title?: string;
  footer?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-2", className)}>
      {title && (
        <h2 className="px-4 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          {title}
        </h2>
      )}
      <div className="overflow-hidden rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--divider-inset)]">
        {children}
      </div>
      {footer && (
        <p className="px-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          {footer}
        </p>
      )}
    </section>
  );
}

interface InsetRowProps {
  icon?: React.ReactNode;
  iconBg?: string;
  label: string;
  subtitle?: string;
  value?: string;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  onClick?: () => void;
}

export function InsetGroupedRow({
  icon,
  iconBg = "bg-vetro-orange",
  label,
  subtitle,
  value,
  trailing,
  showChevron = false,
  onClick
}: InsetRowProps) {
  const inner = (
    <>
      {icon && (
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-white",
            iconBg
          )}
        >
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium leading-tight">{label}</div>
        {subtitle && (
          <div className="mt-0.5 text-xs text-[var(--text-secondary)] leading-snug">
            {subtitle}
          </div>
        )}
      </div>
      {value && (
        <span className="shrink-0 text-sm text-[var(--text-secondary)]">{value}</span>
      )}
      {trailing}
      {showChevron && (
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)] opacity-55" />
      )}
    </>
  );

  const baseClass = "flex w-full items-center gap-3 px-4 py-3 text-left min-h-[52px]";

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(baseClass, "ios-row-press cursor-pointer")}
      >
        {inner}
      </button>
    );
  }

  return <div className={baseClass}>{inner}</div>;
}
