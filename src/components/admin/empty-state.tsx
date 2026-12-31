import { CircleAlert, Inbox, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AdminEmptyStateProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  compact?: boolean;
  error?: boolean;
  action?: { label: string; onClick: () => void };
}

export function AdminEmptyState({
  title,
  description,
  compact,
  error,
  icon: Icon = error ? CircleAlert : Inbox,
  action,
}: AdminEmptyStateProps) {
  return (
    <div
      className={`flex w-full min-w-0 flex-col items-center gap-3 px-3 text-center text-sm whitespace-normal ${compact ? 'py-5' : 'py-10 sm:py-14'}`}
    >
      {!compact && (
        <Icon
          aria-hidden="true"
          className={
            error ? 'text-destructive size-8' : 'text-muted-foreground size-8'
          }
          strokeWidth={1.5}
        />
      )}
      <div
        role={error ? 'alert' : 'status'}
        className="max-w-sm space-y-1 [overflow-wrap:anywhere]"
      >
        <p className="text-foreground font-medium">{title}</p>
        <p className="text-muted-foreground leading-relaxed text-pretty">
          {description}
        </p>
      </div>
      {action && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
