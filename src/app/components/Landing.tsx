import { useEffect, useState } from 'react';
import { Button } from './ui/button';
import backgroundImage from './unbiasBackground.png';
import butterflyLogo from './butterflyLogo.png';

interface LandingProps {
  onLoginClick: () => void;
  onSignupClick: () => void;
}

export function Landing({ onLoginClick, onSignupClick }: LandingProps) {
  const [heroBlur, setHeroBlur] = useState(0);
  const [heroOpacity, setHeroOpacity] = useState(1);

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      const maxBlur = 6;
      const start = 140;
      const range = 900;
      const progress = Math.min(1, Math.max(0, (y - start) / range));
      const blur = progress * maxBlur;
      const opacity = Math.max(0.65, 1 - progress * 0.5);
      setHeroBlur(blur);
      setHeroOpacity(opacity);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div
      className="min-h-screen bg-cover bg-center bg-no-repeat bg-fixed text-foreground"
      style={{ backgroundImage: `url(${backgroundImage})`, backgroundPosition: '50% 35%' }}
    >

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-8">
        <div className="flex items-center gap-3">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl">
            <img
              src={butterflyLogo}
              alt="Unbias logo"
              className="h-8 w-8 object-contain"
            />
          </div>
          <div>
            <div className="text-xl font-serif">unbias.</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={onSignupClick} className="rounded-full border-purple-200 bg-white/80">
            Create account
          </Button>
          <Button onClick={onLoginClick} className="rounded-full bg-gradient-to-r from-primary to-purple-300">
            Log In
          </Button>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-32">
        <section
          className="min-h-[70vh] grid grid-cols-1 gap-12 lg:grid-cols-[1fr_1fr] items-center"
          style={{ filter: `blur(${heroBlur}px)`, opacity: heroOpacity }}
        >
          <div className="space-y-7">
            <h1 className="text-4xl font-semibold leading-tight md:text-5xl">
              Unbias women's performance reviews and compensation outcomes.
            </h1>
            <p
              className="text-base text-foreground md:text-lg"
              style={{
                textShadow:
                  '0 1px 3px rgba(255,255,255,0.55), 0 6px 18px rgba(255,255,255,0.8), 0 0 30px rgba(255,255,255,0.7)',
              }}
            >
              We help workplace leaders and people teams spot biased descriptors,
              rewrite for clarity, and reduce the compensation penalties that follow
              loaded language.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button onClick={onLoginClick} className="rounded-full bg-gradient-to-r from-primary to-purple-300">
                Log In
              </Button>
              <Button variant="outline" className="rounded-full border-purple-200 bg-white/80" asChild>
                <a href="#about">About Unbias</a>
              </Button>
            </div>
          </div>

          <div className="relative">
            <div className="rounded-[32px] bg-white/55 p-8 shadow-[0_2px_6px_rgba(15,23,42,0.06)] backdrop-blur-sm">
              <div className="space-y-5">
                <div className="rounded-2xl p-4 text-sm">
                  <div className="text-center text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                    Feedback in reviews for women vs men
                  </div>
                  <div className="mt-3 space-y-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-12 text-[10px] font-semibold uppercase text-muted-foreground">Women</div>
                      <div className="flex-1">
                        <div
                          className="flex h-3 overflow-hidden rounded-full"
                          style={{ backgroundColor: '#DFD8EB' }}
                        >
                          <div className="h-full" style={{ width: '71%', backgroundColor: '#866FA6' }}></div>
                          <div className="h-full" style={{ width: '23%', backgroundColor: '#BBAECF' }}></div>
                        </div>
                        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
                          <span>71% negative</span>
                          <span>23% constructive</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-12 text-[10px] font-semibold uppercase text-muted-foreground">Men</div>
                      <div className="flex-1">
                        <div
                          className="flex h-3 overflow-hidden rounded-full"
                          style={{ backgroundColor: '#DFD8EB' }}
                        >
                          <div className="h-full" style={{ width: '2%', backgroundColor: '#866FA6' }}></div>
                          <div className="h-full" style={{ width: '81%', backgroundColor: '#BBAECF' }}></div>
                        </div>
                        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
                          <span>2% negative</span>
                          <span>81% constructive</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-[10px] text-muted-foreground">
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#866FA6' }}></span>
                        </span>
                        Negative feedback
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#BBAECF' }}></span>
                        </span>
                        Constructive feedback
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-8 -right-4 hidden h-20 w-40 rounded-full bg-white/55 shadow-[0_2px_6px_rgba(15,23,42,0.05)] md:block"></div>
          </div>
        </section>

        <section className="mt-32" id="treatment">
          <div className="rounded-3xl bg-white/85 p-8 shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
            <h2 className="text-2xl font-serif text-foreground">Our purpose</h2>
            <div className="mt-4 space-y-4 text-sm text-muted-foreground">
              <p>
                In the workplace, women are often perceived as "aggressive" or "stubborn" for exhibiting the same leadership behaviors that are viewed as assertive when displayed by men.
              </p>
              <p>
                Women who assert themselves in salary or raise negotiations are more likely to be labeled "aggressive."
              </p>
              <p>
                Because of this backlash, women may negotiate less or soften their asks, directly impacting starting salary, raises, bonuses, and equity.
              </p>
              <p>
                This is a confidence gap, not an educational gap. Women are taught to second-guess themselves since there is this sort of leadership penalty.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-16 rounded-3xl bg-white/80 p-8 shadow-[0_2px_6px_rgba(15,23,42,0.05)]" id="impact">
          <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <h2 className="text-2xl font-serif text-foreground">The confidence gap</h2>
              <p className="mt-3 text-sm text-muted-foreground">
                When leadership behaviors are praised in men and penalized in women, feedback becomes a hidden tax.
                Our work focuses on making that bias visible and actionable.
              </p>
              <p className="mt-4 text-sm text-muted-foreground">
                We help teams align on consistent language, reduce bias in promotion decisions, and build a culture of equitable recognition.
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-6">
              <h3 className="text-lg font-serif text-foreground">How we support teams</h3>
              <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
                <li>1. Pilot with a focused team.</li>
                <li>2. Review flagged terms together.</li>
                <li>3. Set standards and scale across cycles.</li>
              </ol>
            </div>
          </div>
        </section>

        <section className="mt-16 rounded-3xl bg-white/80 px-8 py-32 shadow-[0_2px_6px_rgba(15,23,42,0.05)]" id="about">
          <div className="space-y-4">
              <h2 className="text-2xl font-serif text-foreground">About unbias</h2>
              <p className="mt-3 text-sm text-muted-foreground">
                unbias is a bias detection and rewrite assistant for performance reviews. We help organizations replace vague labels with behavior-based feedback so women are evaluated fairly.
              </p>
              <p className="text-sm text-muted-foreground">
                Sample paragraph: Add a short story about the origin of unbias and the people it supports across teams.
              </p>
              <p className="text-sm text-muted-foreground">
                Sample paragraph: Include the core values or principles that guide the product and how you measure impact.
              </p>
              <p className="text-sm text-muted-foreground">
                Sample paragraph: Share a brief vision statement about the future you want to create for equitable reviews.
              </p>
              <p className="text-sm text-muted-foreground">
                Sample paragraph: Describe how teams use unbias in practice, from draft feedback to final review meetings.
              </p>
              <p className="text-sm text-muted-foreground">
                Sample paragraph: Add a note about the research or data sources that informed the product direction.
              </p>
              <p className="text-sm text-muted-foreground">
                Sample paragraph: Highlight the outcomes you want leaders to see when bias is reduced across cycles.
              </p>
              <p className="text-sm text-muted-foreground">
                Sample paragraph: Include a short placeholder for a customer quote or success story.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-purple-100/70 px-4 py-2 text-sm text-purple-700">
                Lets unbias the behavioral expectations of women in the workplace.
              </div>
          </div>
        </section>
      </main>
    </div>
  );
}
