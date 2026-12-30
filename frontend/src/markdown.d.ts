/** Markdown files imported as text: `import('x.md', { with: { loader: 'text' } })`. */
declare module '*.md' {
  const text: string;
  export default text;
}
