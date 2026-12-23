import { Component, type ReactNode } from "react";
import { REPO_URL } from "../lib/site";

const SECONDARY = "rounded-xl border border-zinc-700 px-4 py-2.5 text-[15px] font-medium text-zinc-100 transition-colors hover:border-zinc-500";

/** Shown instead of a blank page. It uses no other part of the app, so the part that broke can't break this too. */
function MessagePage({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--canvas)] px-6 text-zinc-300">
      <div role="alert" className="max-w-[46ch]">
        <h1 className="text-[28px] font-semibold tracking-tight text-zinc-50">{title}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-zinc-400">{text}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          {children}
          <a href="/" className={SECONDARY}>
            See all lessons
          </a>
        </div>
        <p className="mt-6 text-[14px] text-zinc-400">
          Still broken?{" "}
          <a href={`${REPO_URL}/issues`} className="text-zinc-200 underline underline-offset-4 hover:text-zinc-50">
            Tell us on GitHub
          </a>
        </p>
      </div>
    </main>
  );
}

export const NotFoundPage = () => (
  <MessagePage title="This page doesn't exist" text="The link may be old, or it has a typing mistake.">
    <a href="/roadmap" className={SECONDARY}>
      Open the roadmap
    </a>
  </MessagePage>
);

const ErrorPage = () => (
  <MessagePage title="Something went wrong" text="This page didn't load properly. Check your internet connection, then reload. That also helps if the site was updated while you had it open.">
    <button type="button" onClick={() => window.location.reload()} className="rounded-xl bg-zinc-100 px-4 py-2.5 text-[15px] font-semibold text-zinc-950 transition-colors hover:bg-zinc-50">
      Reload the page
    </button>
  </MessagePage>
);

/** Catches any crash below it, and any lesson that fails to download. React only offers this as a class. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <ErrorPage /> : this.props.children;
  }
}
