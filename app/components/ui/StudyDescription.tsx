import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

type StudyDescriptionProps = {
  content: string | null | undefined;
  className?: string;
};

const markdownComponents: Components = {
  a({ href, children, title }) {
    const isExternal = href?.startsWith("https://") || href?.startsWith("http://");

    return (
      <a
        href={href}
        title={title}
        target={isExternal ? "_blank" : undefined}
        rel={isExternal ? "noopener noreferrer" : undefined}
        className="break-all text-primary underline underline-offset-2"
      >
        {children}
      </a>
    );
  },
  p: ({ children }) => <p className="my-1 first:mt-0 last:mb-0">{children}</p>,
  h1: ({ children }) => <h1 className="my-2 text-lg font-semibold">{children}</h1>,
  h2: ({ children }) => <h2 className="my-2 text-base font-semibold">{children}</h2>,
  h3: ({ children }) => <h3 className="my-2 text-sm font-semibold">{children}</h3>,
  hr: () => <hr className="my-2 border-border" />,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-5">{children}</ol>,
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-border pl-3 italic">{children}</blockquote>
  ),
  table: ({ children }) => (
    <table className="my-2 block max-w-full overflow-x-auto">{children}</table>
  ),
};

export function StudyDescription({ content, className }: StudyDescriptionProps) {
  if (!content?.trim()) return null;

  return (
    <div
      className={cn(
        "min-w-0 max-w-full break-words [&_p]:leading-relaxed",
        className
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
