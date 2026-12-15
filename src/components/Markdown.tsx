import ReactMarkdown, { type Components } from 'react-markdown';

// No rehype-raw: raw HTML in model output is shown as text, never rendered.
// Tailwind preflight resets headings and lists, so they are styled here.
const components: Components = {
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline dark:text-blue-400">
      {children}
    </a>
  ),
  h1: ({ children }) => <h3 className="mt-3 mb-1 text-base font-semibold">{children}</h3>,
  h2: ({ children }) => <h3 className="mt-3 mb-1 text-base font-semibold">{children}</h3>,
  h3: ({ children }) => <h3 className="mt-3 mb-1 text-base font-semibold">{children}</h3>,
  h4: ({ children }) => <h4 className="mt-2 mb-1 font-semibold">{children}</h4>,
  p: ({ children }) => <p className="my-1.5 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="my-1.5 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-1.5 list-decimal space-y-1 pl-5">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  code: ({ children }) => (
    <code className="rounded bg-neutral-100 px-1 py-0.5 font-mono text-[0.85em] dark:bg-neutral-800">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded bg-neutral-100 p-2 text-xs dark:bg-neutral-800">{children}</pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-neutral-300 pl-3 text-neutral-700 dark:text-neutral-300">{children}</blockquote>
  ),
  img: ({ alt }) => <span>{alt ?? ''}</span>, // no remote images from model output
};

export function Markdown({ text }: { text: string }) {
  return (
    <div className="text-sm">
      <ReactMarkdown components={components}>{text}</ReactMarkdown>
    </div>
  );
}
