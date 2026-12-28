// Boundary keeps one render error from emptying the window (37.6,
// FR-11). What it holds goes from the screen, and its fallback shows,
// if any. Nothing is drawn again by itself, or an error that repeats
// would loop: only again() or a new `of` does.
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  // of is what is drawn: another value is another try.
  of?: unknown;
  // failed hears of each error once.
  failed: (error: unknown, stack: string) => void;
  // fallback shows instead; none: nothing does.
  fallback?: (error: unknown, again: () => void) => ReactNode;
  children: ReactNode;
}

interface State {
  // bad holds the error, which may be any value, even undefined.
  bad: { error: unknown } | null;
}

export class Boundary extends Component<Props, State> {
  override state: State = { bad: null };

  static getDerivedStateFromError(error: unknown): State {
    return { bad: { error } };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    this.props.failed(error, info.componentStack ?? '');
  }

  override componentDidUpdate(before: Props): void {
    if (this.state.bad && !Object.is(before.of, this.props.of)) {
      this.again();
    }
  }

  readonly again = (): void => {
    this.setState({ bad: null });
  };

  override render(): ReactNode {
    const { bad } = this.state;
    return bad ? this.props.fallback?.(bad.error, this.again) : this.props.children;
  }
}
