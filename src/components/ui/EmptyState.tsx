import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  compact?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  compact = false,
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--sf-border)] bg-[var(--sf-surface-2)]/40 text-center ${
        compact ? 'px-5 py-7' : 'px-6 py-12'
      }`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/12 text-violet-500 dark:text-violet-300">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[var(--sf-text)]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--sf-text-secondary)]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
