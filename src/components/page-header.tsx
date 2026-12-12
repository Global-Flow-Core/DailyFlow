import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: string;
  description?: string;
  /** Pastilles affichées à côté du titre (ex. phase du module). */
  badge?: React.ReactNode;
  /** Actions alignées à droite (boutons). */
  actions?: React.ReactNode;
  className?: string;
};

export function PageHeader({ title, description, badge, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex min-w-0 flex-col items-start justify-between gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-center", className)}>
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
          {badge}
        </div>
        {description ? <p className="text-sm text-muted-foreground md:text-[15px]">{description}</p> : null}
      </div>
      {actions ? <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">{actions}</div> : null}
    </div>
  );
}
