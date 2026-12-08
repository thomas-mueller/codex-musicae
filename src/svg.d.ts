/** An SVG file imported `with { loader: 'text' }` is its text. */
declare module '*.svg' {
  const text: string;
  export default text;
}

/** A PNG file imported `with { loader: 'dataurl' }` is the image itself, as a data URL. */
declare module '*.png' {
  const url: string;
  export default url;
}
