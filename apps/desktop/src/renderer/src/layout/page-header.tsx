interface PageHeaderProps {
  summary: string;
  title: string;
}

export const PageHeader = ({ summary, title }: PageHeaderProps) => (
  <div className="mb-8">
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
    <p className="mt-1.5 max-w-[65ch] text-pretty text-muted-foreground">{summary}</p>
  </div>
);
