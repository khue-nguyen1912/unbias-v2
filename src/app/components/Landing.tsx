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
          <Button
            variant="outline"
            onClick={onSignupClick}
            className="rounded-full border-purple-200 bg-white/80 px-4 py-2 text-sm sm:px-5 sm:py-2.5 sm:text-base"
          >
            Create account
          </Button>
          <Button
            onClick={onLoginClick}
            className="rounded-full bg-gradient-to-r from-primary to-purple-300 px-4 py-2 text-sm sm:px-5 sm:py-2.5 sm:text-base"
          >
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
             We make workplace bias visible and measurable, detecting the gendered language that costs women thousands in earnings and creates systemic financial disadvantage.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={onLoginClick}
                className="rounded-full bg-gradient-to-r from-primary to-purple-300 px-6 py-3 text-base sm:px-5 sm:py-2.5 sm:text-sm"
              >
                Log In
              </Button>
              <Button
                variant="outline"
                className="rounded-full border-purple-200 bg-white/80 px-6 py-3 text-base sm:px-5 sm:py-2.5 sm:text-sm"
                asChild
              >
                <a href="#about">About Unbias</a>
              </Button>
            </div>
          </div>

          <div className="relative">
            <div className="rounded-[32px] bg-white/55 p-5 shadow-[0_2px_6px_rgba(15,23,42,0.06)] backdrop-blur-sm sm:p-8">
              <div className="space-y-5">
                <div className="rounded-2xl p-4 text-sm">
                  <div className="text-center text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground sm:text-[11px]">
                    Feedback in reviews for women vs men
                  </div>
                  <div className="mt-3 space-y-3 text-[11px] sm:text-xs">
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
                In the workplace, women are often perceived as "aggressive" or "stubborn" for exhibiting the same leadership behaviors that are viewed as assertive when displayed by men. Women who advocate for themselves in salary or raise negotiations are more likely to be labeled "aggressive," creating a professional penalty that directly impacts compensation, promotions, and long-term financial equity. This isn't an education gap or a confidence gap—it's a systemic bias embedded in performance reviews and workplace feedback. Over time, biased language in these evaluations shapes earning potential, wealth accumulation, and access to credit. Our platform addresses this by detecting biased language in performance reviews and translating it into measurable financial impact, empowering users to understand how workplace bias becomes financial inequality.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-16 rounded-3xl bg-white/80 p-8 shadow-[0_2px_6px_rgba(15,23,42,0.05)]" id="impact">
          <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div className="lg:col-span-2">
              <h2 className="text-2xl font-serif text-foreground">The confidence gap</h2>
              <p className="mt-3 text-sm text-muted-foreground">
                When leadership behaviors are praised in men and penalized in women, feedback becomes a hidden tax. Our work focuses on making that bias visible and actionable. We help teams align on consistent language, reduce bias in promotion decisions, and build a culture of equitable recognition. By detecting biased patterns in performance reviews and translating them into measurable outcomes, we empower organizations to close the gap between perception and reality, turning workplace fairness into a data-driven commitment, not just an aspiration.
                We help teams align on consistent language, reduce bias in promotion decisions, and build a culture of equitable recognition.
              </p>
            </div>
            </div>
        </section>

        <section className="mt-16 rounded-3xl bg-white/80 px-8 py-8 md:py-10 shadow-[0_2px_6px_rgba(15,23,42,0.05)]" id="about">
          <div className="space-y-4">
            <h2 className="text-2xl font-serif text-foreground">About unbias</h2>
            <h3 className="pt-2 text-lg font-semibold text-foreground">The Compounding Effect</h3>
            <p className="mt-3 text-sm text-muted-foreground">
              Biased performance reviews lead to 5-10% lower annual raises. Over a decade, this translates to $50,000+ in lost earnings. Women enter banking relationships with systematically lower income, fewer savings, and higher debt-to-income ratios, not because of different skills or choices, but because of gendered language in workplace evaluations. Our platform exposes this hidden tax and quantifies exactly how feedback affects financial futures.
            </p>
            <h3 className="pt-2 text-lg font-semibold text-foreground">How Banking Inherits Workplace Bias</h3>
            <p className="text-sm text-muted-foreground">
              Banks claim their decisions are objective and data-driven, but loan algorithms do not ask why income is lower. Credit models do not account for gendered feedback. Risk assessments penalize outcomes that originated from bias. The result is higher mortgage interest rates that cost $30K-$50K over 30 years, stricter business loan terms that limit entrepreneurship, lower credit card limits, and higher APRs. The system mistakes discrimination for creditworthiness, amplifying workplace bias into lifetime financial disadvantage.
            </p>
            <h3 className="pt-2 text-lg font-semibold text-foreground">Why Upstream Intervention Matters</h3>
            <p className="text-sm text-muted-foreground">
              Traditional approaches to banking equality focus on the bank itself: fairer lending practices, algorithmic audits, regulatory oversight. But by the time someone applies for a loan, the damage is already done. Their income, credit history, and debt ratios already reflect years of biased evaluations. unbias takes a different approach: we fix bias before it becomes financial data. By detecting and correcting biased language in performance reviews, we prevent it from compounding across decades and determining financial futures.
            </p>
            <h3 className="pt-2 text-lg font-semibold text-foreground">Our Vision</h3>
            <p className="text-sm text-muted-foreground">
              We envision a future where performance reviews are free from gendered language, where workplace feedback does not penalize leadership, and where banking decisions are not built on inherited bias. unbias is building tools that make the invisible pipeline visible, showing how a single word in a review becomes thousands of dollars in lost wealth. We are creating accountability at the source, turning workplace fairness into a financial intervention that benefits individuals, organizations, and the entire economic system.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
