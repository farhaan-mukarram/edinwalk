import { Component, type ReactNode } from "react";

/** Shown instead of a blank page if the app crashes. React only offers this for classes. */
export class ErrorScreen extends Component<{
  children: ReactNode;
}> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="mx-auto max-w-xl space-y-4 px-5 py-16">
        <h1 className="text-4xl leading-tight font-extrabold">
          Something went wrong
        </h1>
        <p className="text-lg">
          Your walk couldn't be shown. Starting again usually fixes it.
        </p>
        {/* Leaves out the walk in the address, in case that's the cause */}
        <a
          href={window.location.pathname}
          className="inline-flex h-12 items-center rounded-lg bg-primary px-6 text-lg font-semibold text-primary-foreground"
        >
          Start again
        </a>
      </main>
    );
  }
}
