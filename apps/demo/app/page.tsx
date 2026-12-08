import { Workbench } from './workbench';

export default function Page() {
  return (
    <main className="mx-auto max-w-[76rem] px-6 pt-16 pb-28 sm:px-10">
      <header className="max-w-[46rem]">
        <p className="font-mono text-sm text-muted">reading-light</p>
        <h1 className="mt-6 font-serif text-5xl leading-[1.06] tracking-tight sm:text-6xl">Let people watch the page being read.</h1>
        <p className="mt-6 max-w-[38rem] text-lg leading-relaxed text-muted">
          A React component for the wait after someone uploads a document. Instead of a spinner, the words light up in
          reading order. When your model answers, the values it found move from the page into your form.
        </p>
      </header>

      <div className="mt-16">
        <Workbench />
      </div>

      <footer className="mt-28 flex flex-wrap justify-between gap-4 border-t border-rule pt-6 text-sm text-muted">
        <span>MIT license. Words are found in the browser; nothing calls a model.</span>
        <a className="text-ink underline underline-offset-4" href="https://github.com/Nebiyu-6249/reading-light">
          Source on GitHub
        </a>
      </footer>
    </main>
  );
}
