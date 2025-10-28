import HorrorVideoComposer from "../components/HorrorVideoComposer";

export default function Page() {
  return (
    <main className="page">
      <div className="hero">
        <div className="hero__overlay" />
        <div className="hero__content">
          <p className="eyebrow">Signal: 213.7 kHz</p>
          <h1>
            Nightfall <span>Transmission</span>
          </h1>
          <p className="lede">
            Witness an experimental horror short rendered live in your browser. The void
            answers when we listen long enough.
          </p>
        </div>
      </div>
      <HorrorVideoComposer />
    </main>
  );
}
