// CSS variables in a style, e.g. { '--fill': color }: React's own type
// has none. With this no style needs a cast, and a misspelt property
// name stays an error (FR-90).
import 'react';

declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/consistent-indexed-object-style -- it adds to React's interface; a Record can't
  interface CSSProperties {
    [name: `--${string}`]: string | number | undefined;
  }
}
