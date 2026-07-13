import Header from './_components/Header'
import DeckQuiz from './_components/DeckQuiz'
import QuizModalButton from './_components/QuizModalButton'
import { Hammer, DollarSign, ShieldCheck, ArrowRight, Bolt, Droplets, Layers, Ruler, Sun, Wind, CalendarClock } from 'lucide-react'

export default function PeakBuildersDecksLanding() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--pb-bg)' }}>
      <Header />

      {/* ---------------- HERO ---------------- */}
      <section className="pbd-hero" id="top">
        <div className="pbd-hero-bg" />
        <div className="pbd-hero-overlay" />
        <div className="pbd-hero-inner">
          {/* Left: copy */}
          <div className="pb-fade-in">
            <span className="pbd-eyebrow">Peak Builders San Diego</span>
            <h1 className="pbd-headline">
              Want to Make the Most of Your <span className="pbd-accent">Backyard?</span>
            </h1>
            <p className="pbd-sub">
              A custom deck could be exactly what your outdoor space is missing. Answer a few quick
              questions to request a free deck design consultation with Peak Builders San Diego.
            </p>
            <p className="pbd-support">
              Custom decks, patio covers, pergolas, railings, resurfacing &amp; outdoor living spaces.
            </p>

            <p className="pbd-hero-30">
              <CalendarClock size={18} strokeWidth={2.4} />
              <span>Engineered to last <strong>decades</strong> of San Diego sun, salt air &amp; weather.</span>
            </p>
          </div>

          {/* Right: quiz + payment reassurance */}
          <div className="pb-slide-up">
            <div className="pbd-card">
              <DeckQuiz />
            </div>
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <div className="pbd-guarantee" style={{ marginTop: 0 }}>
                <span className="pbd-guarantee-ic"><ShieldCheck size={18} strokeWidth={2.4} /></span>
                <span>You don&apos;t start paying until your deck is ready - with our financing plan.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- TRUST BADGES ---------------- */}
      <section className="pbd-badges">
        <div className="pbd-badge-card">
          <span className="pbd-badge-ic"><Hammer size={19} /></span>
          <div>
            <div className="pbd-badge-title">Hundreds of Decks Built</div>
            <div className="pbd-badge-sub">Completed across San Diego County.</div>
          </div>
        </div>
        <div className="pbd-badge-card">
          <span className="pbd-badge-ic"><DollarSign size={19} /></span>
          <div>
            <div className="pbd-badge-title">Financing From $219/mo</div>
            <div className="pbd-badge-sub">$0 down - start your deck without paying upfront.</div>
          </div>
        </div>
        <div className="pbd-badge-card">
          <span className="pbd-badge-ic"><ShieldCheck size={19} /></span>
          <div>
            <div className="pbd-badge-title">Licensed, Insured &amp; Warrantied</div>
            <div className="pbd-badge-sub">Quality work backed in writing.</div>
          </div>
        </div>
      </section>

      {/* ---------------- BEFORE / AFTER ---------------- */}
      <section className="pbd-ba-wrap">
        <div className="pbd-ba-card pb-fade-in">
          <div className="pbd-ba-head">
            <h2 className="pbd-ba-title">
              From Unused Yard to <span className="pbd-ba-titleq">Outdoor Living Space</span>
            </h2>
            <p className="pbd-ba-sub">See the kind of transformation San Diego homeowners are getting.</p>
          </div>
          <div className="pbd-ba-grid">
            <div className="pbd-ba-item">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="pbd-ba-img" src="/sandiego_decks/before.jpg" alt="Bare backyard before a new deck" />
              <span className="pbd-ba-tag before">Before</span>
              <div className="pbd-ba-cap">Unused backyard</div>
            </div>
            <div className="pbd-ba-item">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="pbd-ba-img" src="/sandiego_decks/after.jpg" alt="Finished custom deck and outdoor living space after" />
              <span className="pbd-ba-tag after">After</span>
              <div className="pbd-ba-cap">Finished custom deck</div>
            </div>
          </div>
          <div style={{ textAlign: 'center', marginTop: 18 }}>
            <QuizModalButton
              className="pb-btn-cta"
              style={{ display: 'inline-flex', width: 'auto', padding: '14px 26px' }}
            >
              Start My Free Deck Design Consultation
              <ArrowRight size={17} />
            </QuizModalButton>
          </div>
        </div>
      </section>

      {/* ---------------- WHY BUILT TO LAST ---------------- */}
      <section className="pbd-why">
        <div className="pbd-why-inner">
          <div className="pbd-why-head pb-fade-in">
            <span className="pbd-why-kicker">Built for the long run</span>
            <h2 className="pbd-why-title">
              Why Our Decks Are Built to Last{' '}
              <span className="pbd-why-titleq">Decades of San Diego Weather</span>
            </h2>
            <p className="pbd-why-sub">
              A finished deck looks the same whether it was built to last 5 years or 30. The real
              difference is underneath - in the hardware, flashing, framing, and drainage you never
              see. Here&apos;s what goes into a deck engineered for decades of San Diego sun, humidity,
              moisture, and coastal salt air.
            </p>
          </div>

          <div className="pbd-why-grid">
            <div className="pbd-why-card">
              <span className="pbd-why-ic"><Bolt size={20} /></span>
              <h3 className="pbd-why-card-title">Corrosion-Resistant Connections</h3>
              <p className="pbd-why-card-text">
                Every joist hanger, bolt, and bracket is galvanized or stainless steel - and matched
                to each other, never mixed. Close to the coast, where salt air eats ordinary hardware,
                we step up to stainless so the connections holding your deck together never rust from
                the inside out.
              </p>
            </div>

            <div className="pbd-why-card">
              <span className="pbd-why-ic"><Droplets size={20} /></span>
              <h3 className="pbd-why-card-title">A Sealed, Flashed Connection to Your Home</h3>
              <p className="pbd-why-card-text">
                The ledger board where the deck meets your house is the #1 place decks fail. We install
                corrosion-resistant flashing - as code requires - to drive water away from the wall and
                framing, so moisture is never trapped against your home.
              </p>
            </div>

            <div className="pbd-why-card">
              <span className="pbd-why-ic"><Layers size={20} /></span>
              <h3 className="pbd-why-card-title">Treated Framing, Re-Sealed at Every Cut</h3>
              <p className="pbd-why-card-text">
                The frame underneath is pressure-treated or naturally rot-resistant lumber. Every
                on-site cut, notch, and drilled hole is re-sealed - because an untreated cut is exactly
                where rot quietly begins, years before it ever shows.
              </p>
            </div>

            <div className="pbd-why-card">
              <span className="pbd-why-ic"><Ruler size={20} /></span>
              <h3 className="pbd-why-card-title">Foundations Engineered for the Load</h3>
              <p className="pbd-why-card-text">
                Posts, beams, joist spacing, and footings are all sized for your deck, your soil, and
                your decking material. A deck can look flawless on day one and still sink or shift later
                if the footings and spans weren&apos;t built for it.
              </p>
            </div>

            <div className="pbd-why-card">
              <span className="pbd-why-ic"><Sun size={20} /></span>
              <h3 className="pbd-why-card-title">Decking Rated for Decades of Sun</h3>
              <p className="pbd-why-card-text">
                We use quality composite decking built to resist the fading, cracking, and rot that San
                Diego sun and humidity cause - backed by 25-to-50-year manufacturer warranties when
                installed to spec, which we always do.
              </p>
            </div>

            <div className="pbd-why-card">
              <span className="pbd-why-ic"><Wind size={20} /></span>
              <h3 className="pbd-why-card-title">Built to Drain and Breathe</h3>
              <p className="pbd-why-card-text">
                Water has to leave, not linger. Correct board gaps, proper slope, and airflow keep water
                from pooling on the frame or against your house - and keep wood out of constant contact
                with soil and standing water.
              </p>
            </div>
          </div>

          <div style={{ textAlign: 'center', marginTop: 30 }}>
            <QuizModalButton
              className="pb-btn-cta"
              style={{ display: 'inline-flex', width: 'auto', padding: '15px 28px' }}
            >
              Get My Free Deck Design Consultation
              <ArrowRight size={17} />
            </QuizModalButton>
          </div>
        </div>
      </section>

      <footer
        style={{
          marginTop: 'auto',
          padding: '22px 24px',
          textAlign: 'center',
          background: 'var(--pb-charcoal-2)',
        }}
      >
        <p style={{ fontSize: 12, color: '#9A9CA2' }}>
          © {new Date().getFullYear()} Peak Builders &amp; Roofers of San Diego. Licensed &amp; Insured.
        </p>
      </footer>
    </div>
  )
}
