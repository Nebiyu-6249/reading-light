import { Hero } from './hero';

export default function Page() {
  return (
    <main className="mx-auto max-w-[44rem] px-6 pt-20 pb-32">
      <p className="font-mono text-sm text-muted">reading-light</p>
      <h1 className="mt-6 font-serif text-5xl leading-[1.08] tracking-tight text-ink sm:text-6xl">
        Let people watch the page being read.
      </h1>
      <p className="mt-6 max-w-[36rem] text-lg leading-relaxed text-muted">
        A React component for the wait after someone uploads a document. Instead of a spinner, the words light up in
        reading order until your model answers.
      </p>

      <div className="mt-14">
        <Hero />
      </div>

      <section className="mt-20 border-t border-ink pt-8">
        <h2 className="font-serif text-2xl">Install</h2>
        <pre className="mt-4 overflow-x-auto border border-rule bg-white px-4 py-3 font-mono text-sm">
          <code>npm install reading-light</code>
        </pre>
        <p className="mt-6 text-sm leading-relaxed text-muted">
          Detection runs in the browser. Files never leave the page, and nothing calls a model.
        </p>
      </section>

      <footer className="mt-24 flex justify-between border-t border-rule pt-6 text-sm text-muted">
        <span>MIT license</span>
        <a className="text-ink underline underline-offset-4" href="https://github.com/Nebiyu-6249/reading-light">
          Source on GitHub
        </a>
      </footer>
    </main>
  );
}
