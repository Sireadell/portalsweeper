import Link from "next/link";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mkp">
      <div className="mkp-in mkp-s">
        <h1 className="mkp-h1">Nothing under this tile</h1>
        <p className="mkp-lead">That page does not exist. Today&apos;s Portal does.</p>
        <Link className="mkp-btn mt-6" href="/cotd">Play today&apos;s Portal</Link>
      </div>
    </main>
  );
}
