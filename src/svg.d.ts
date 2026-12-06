/** An SVG file imported `with { loader: 'text' }` is its text. */
declare module '*.svg' {
  const text: string;
  export default text;
}
