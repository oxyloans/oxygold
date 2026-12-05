import { useEffect, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import oxygoldLogo from '../assets/oxygoldlogo-wk.webp';

const forms = {
  lender: 'https://forms.gle/wC9YSjaHDHre24mf8',
  riceEnglish: 'https://forms.gle/apnWCcCFFJVyR3Vk9',
  riceTelugu: 'https://forms.gle/pxvXAxNJTx2NmYcX9',
};

const Arrow = () => <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10" /></svg>;
const Symbol = ({ type }: { type: 'lender' | 'rice' | 'gift' | 'calendar' }) => (
  <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {type === 'lender' ? <><path d="m3 9 9-6 9 6H3ZM5 10v8m5-8v8m4-8v8m5-8v8M3 21h18M4 18h16" /></> : type === 'rice' ? <><path d="M12 22V3M12 10C5 10 4 6 4 4c5 0 8 3 8 6ZM12 15c7 0 8-4 8-6-5 0-8 3-8 6ZM12 20c-7 0-8-4-8-6 5 0 8 3 8 6Z" /></> : type === 'calendar' ? <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2" /></> : <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M5 12v9h14v-9M12 8v13M12 8C3 8 5 1 9 4l3 4Zm0 0c9 0 7-7 3-4l-3 4Z" /></>}
  </svg>
);

const SilverRewardCampaign = () => {
  const reduced = useReducedMotion();
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Buy 5 Grams. Win 5 Grams! | OxyGold.AI';
    return () => { document.title = previousTitle; };
  }, []);

  const reveal = (delay = 0) => ({
    initial: reduced ? false as const : { opacity: 0, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.05 },
    transition: { duration: reduced ? 0 : 0.45, delay: reduced ? 0 : delay },
  });
  const FormLink = ({ href, children, secondary = false }: { href: string; children: ReactNode; secondary?: boolean }) => (
    <motion.a className={`src-action${secondary ? ' src-secondary' : ''}`} href={href} target="_blank" rel="noopener noreferrer" whileHover={reduced ? undefined : { y: -2 }} whileTap={reduced ? undefined : { scale: 0.985 }}>
      <span>{children}<small>Opens Google Form in a new tab</small></span><Arrow />
    </motion.a>
  );

  return (
    <main className="src-page">
      <style>{`
        .src-page { --ink:#fff; --muted:rgba(255,255,255,.72); --gold:#F5D36C; --gold-primary:#D4AF37; --line:rgba(255,255,255,.12); color:var(--ink); background:#0B021D; min-height:100vh; font-family:Inter, "Segoe UI", system-ui, "Noto Sans Telugu", sans-serif; line-height:1.6; }
        .src-page *, .src-page *::before, .src-page *::after {box-sizing:border-box;}
        .src-page h1,.src-page h2,.src-page h3,.src-page p {margin:0;}
        .src-shell {width:min(1160px, calc(100% - 64px));margin-inline:auto;}
        .src-header {background:#0F081D;border-bottom:1px solid var(--line);}
        .src-header .src-shell {min-height:84px;display:flex;align-items:center;justify-content:space-between;gap:16px;}
        .src-brand {display:flex;align-items:center;gap:10px;flex-shrink:0;text-decoration:none;color:var(--ink);font-size:20px;font-weight:750;letter-spacing:-.03em;}
        .src-brand img {display:block;width:auto;height:64px;object-fit:contain;}
        .src-header-note {flex-shrink:0;padding:8px 14px;border:1px solid rgba(212,175,55,.3);border-radius:999px;background:rgba(212,175,55,.1);color:var(--gold);font-size:13px;font-weight:700;letter-spacing:.02em;white-space:nowrap;}
        .src-hero {background:linear-gradient(180deg,#2B0A59 0%,#1B063D 50%,#0B021D 100%);}
        .src-hero .src-shell {display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1.15fr);align-items:center;gap:32px;padding-block:64px;}
        .src-hero .src-shell > * {min-width:0;}
        .src-eyebrow {font-size:12px;font-weight:750;letter-spacing:.12em;color:var(--gold);text-transform:uppercase;}
        .src-page h1 {font-size:clamp(36px,5.2vw,72px);line-height:1.07;letter-spacing:-.045em;font-weight:850;margin-block:16px 20px;}
        .src-page h1 span {display:block;background:linear-gradient(90deg,#D4AF37,#F5D36C);background-clip:text;-webkit-background-clip:text;color:transparent;}
        .src-intro {font-size:clamp(16px,1.8vw,20px);color:var(--muted);max-width:620px;}
        .src-intro strong {color:var(--gold);}
        .src-hero-cta {display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:48px;margin-top:24px;padding:12px 18px;border:1px solid #D4AF37;border-radius:12px;background:linear-gradient(100deg,#D4AF37,#F5D36C);color:#1B053A;text-decoration:none;font-size:14px;font-weight:800;box-shadow:0 6px 22px rgba(212,175,55,.24);transition:box-shadow .25s,filter .25s;}
        .src-hero-cta svg {width:18px;height:18px;}
        .src-hero-cta:hover {box-shadow:0 9px 28px rgba(212,175,55,.38);filter:brightness(1.04);}
        .src-frequency {display:flex;align-items:center;gap:12px;width:100%;min-width:0;max-width:100%;margin-top:26px;overflow-x:auto;scrollbar-width:none;}
        .src-frequency::-webkit-scrollbar {display:none;}
        .src-frequency-label {display:flex;align-items:center;gap:6px;flex-shrink:0;font-size:clamp(10px,1.3vw,13px);font-weight:750;color:var(--ink);white-space:nowrap;}
        .src-frequency-label svg {width:19px;height:19px;color:var(--gold);}
        .src-periods {display:flex;flex-wrap:nowrap;align-items:center;gap:7px;flex-shrink:0;font-size:clamp(11px,1.5vw,16px);font-weight:800;line-height:1.6;white-space:nowrap;}
        .src-periods .src-day {color:#F5D36C;}
        .src-periods .src-week {color:#C4B5FD;}
        .src-periods .src-month {color:#E5E7EB;}
        .src-periods .src-separator {color:rgba(255,255,255,.5);font-weight:500;}
        .src-medal-wrap {display:grid;justify-items:center;gap:18px;width:100%;min-width:0;}
        .src-original-image {display:block;visibility:visible;content-visibility:visible;width:100%;max-width:700px;height:auto;object-fit:contain;border:1px solid rgba(212,175,55,.3);border-radius:20px;box-shadow:0 20px 55px rgba(0,0,0,.4);}
        .src-medal-caption {font-size:13px;font-weight:650;color:var(--muted);text-align:center;}
        .src-content {padding-block:52px 48px;}
        .src-section-heading {max-width:800px;margin:0 auto 30px;text-align:center;}
        .src-page h2 {font-size:clamp(25px,3.4vw,38px);letter-spacing:-.035em;line-height:1.2;margin-bottom:12px;}
        .src-section-heading p {color:var(--muted);font-size:16px;}
        .src-section-heading p+p {margin-top:8px;}
        .src-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px;align-items:stretch;}
        .src-card {background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:18px;padding:28px;display:flex;flex-direction:column;gap:14px;box-shadow:0 6px 22px rgba(0,0,0,.2);min-width:0;}
        .src-card-top {display:flex;justify-content:space-between;align-items:center;}
        .src-icon {width:52px;height:52px;display:grid;place-items:center;background:rgba(212,175,55,.12);color:var(--gold);border-radius:12px;}
        .src-number {font-size:13px;font-weight:750;color:var(--muted);}
        .src-page h3 {font-size:clamp(19px,2.3vw,24px);line-height:1.3;letter-spacing:-.025em;}
        .src-card p {font-size:15px;color:var(--muted);}
        .src-card p strong {color:#fff;}
        .src-actions {display:grid;gap:10px;margin-top:auto;padding-top:8px;}
        .src-action {display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:62px;padding:12px 16px;border:1px solid var(--gold-primary);border-radius:10px;background:linear-gradient(100deg,#D4AF37,#F5D36C);color:#1B053A;text-decoration:none;font-size:14px;font-weight:700;line-height:1.4;}
        .src-action span {min-width:0;overflow-wrap:anywhere;}
        .src-action svg {flex-shrink:0;}
        .src-action small {display:block;font-size:11px;font-weight:400;margin-top:4px;color:rgba(27,5,58,.78);}
        .src-secondary {background:rgba(255,255,255,.04);color:var(--gold);border-color:rgba(212,175,55,.45);}
        .src-action:hover {background:linear-gradient(100deg,#F5D36C,#D4AF37);color:#1B053A;}
        .src-secondary:hover {background:rgba(212,175,55,.14);color:#fff;}
        .src-page a:focus-visible {outline:3px solid var(--gold);outline-offset:4px;}
        .src-reward {margin-top:26px;border:1px solid rgba(212,175,55,.3);background:linear-gradient(110deg,rgba(212,175,55,.1),rgba(138,91,255,.08));border-radius:16px;padding:28px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:20px;align-items:start;}
        .src-reward .src-icon {background:rgba(212,175,55,.16);color:var(--gold);}
        .src-reward h3 {margin-bottom:10px;color:var(--gold);}
        .src-reward p {font-size:16px;color:rgba(255,255,255,.82);}
        .src-reward p+p {margin-top:10px;font-weight:650;}
        .src-footer {background:#0F081D;border-top:1px solid var(--line);text-align:center;padding-block:30px 36px;}
        .src-footer p {font-weight:750;font-size:clamp(14px,2vw,18px);}
        .src-footer strong {display:block;color:var(--gold);font-size:23px;margin-top:5px;}
        @media(max-width:900px){.src-shell{width:calc(100% - 48px)}.src-hero .src-shell{gap:24px;padding-block:44px;}.src-card{padding:22px;}}
        @media(max-width:900px){.src-hero .src-shell{grid-template-columns:1fr;text-align:center;padding-block:44px;gap:26px;}.src-intro{margin-inline:auto;}.src-frequency{margin-inline:auto;}.src-frequency-label,.src-periods{justify-content:center;}.src-original-image{max-width:700px;}}
        @media(max-width:700px){.src-shell{width:calc(100% - 32px)}.src-header .src-shell{min-height:74px;gap:8px;}.src-brand img{height:48px;}.src-header-note{padding:6px 9px;font-size:11px;}.src-hero .src-shell{grid-template-columns:1fr;text-align:center;padding-block:36px;gap:28px;}.src-intro{margin-inline:auto;}.src-frequency-label,.src-periods{justify-content:center;}.src-original-image{max-width:100%;}.src-grid{grid-template-columns:1fr;gap:16px;}.src-content{padding-block:34px;}.src-card{padding:22px;}.src-action{min-height:56px;padding:10px 12px;font-size:12px;}.src-action small{font-size:10px;}.src-reward{grid-template-columns:1fr;padding:22px;gap:14px;}.src-section-heading{margin-bottom:24px;}}
        @media(max-width:360px){.src-shell{width:calc(100% - 24px)}.src-page h1{font-size:31px;}.src-header-note{padding:5px 8px;font-size:10px;}.src-card,.src-reward{padding:17px;}.src-frequency{gap:8px;}.src-periods{gap:5px;font-size:11px;}.src-action{min-height:52px;padding:9px 10px;font-size:11px;}}
        @media(prefers-reduced-motion:reduce){.src-page *, .src-page *::before,.src-page *::after{scroll-behavior:auto!important;transition:none!important;animation:none!important;}}
      `}</style>
      <motion.header className="src-header" {...reveal()}><div className="src-shell"><a className="src-brand" href="/" aria-label="OxyGold home"><img src={oxygoldLogo} alt="" /></a><span className="src-header-note">Buy 5g. Win 5g.</span></div></motion.header>
      <section className="src-hero" aria-labelledby="src-title">
        <div className="src-shell">
          <motion.div {...reveal(.08)}>
            <p className="src-eyebrow">A Special Silver Reward Campaign</p>
            <h1 id="src-title">BUY 5 GRAMS.<span>WIN 5 GRAMS!</span></h1>
            <p className="src-intro">One lucky winner will receive an additional <strong>FREE 5 GRAMS OF SILVER!</strong></p>
            <div className="src-frequency"><div className="src-frequency-label"><Symbol type="calendar" />Winner Selection</div><div className="src-periods"><span className="src-day">Every Day</span><span className="src-separator" aria-hidden="true">|</span><span className="src-week">Every Week</span><span className="src-separator" aria-hidden="true">|</span><span className="src-month">Every Month</span></div></div>
            <motion.a className="src-hero-cta" href="#src-participate" whileHover={reduced ? undefined : { y: -2 }} whileTap={reduced ? undefined : { scale: 0.98 }}>Choose your entry option<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14m-7-7 7 7 7-7" /></svg></motion.a>
          </motion.div>
          <motion.div className="src-medal-wrap" {...reveal(.16)}><motion.img className="src-original-image" src="https://i.ibb.co/39cyrmgr/Whats-App-Image-2026-12-04-at-4-14-24-PM.jpg" alt="OxyGold silver reward campaign" loading="eager" decoding="async" fetchPriority="high" /><p className="src-medal-caption">An additional silver reward for one lucky winner</p></motion.div>
        </div>
      </section>
      <section className="src-content src-shell" aria-labelledby="src-participate">
        <motion.div className="src-section-heading" {...reveal(.08)}>
          <h2 id="src-participate">PARTICIPATE IN THE CAMPAIGN</h2>
          <p>We invite all <strong>OxyLoans lenders</strong> and <strong>ASKOXY.AI rice customers</strong> to participate in this special campaign.</p>
          <p>Please select your respective category below and submit your details through the appropriate Google Form.</p>
        </motion.div>
        <div className="src-grid">
          <motion.article className="src-card" {...reveal(.14)} whileHover={reduced ? undefined : { y: -4, transition: { duration: 0.25, delay: 0 } }}>
            <div className="src-card-top"><div className="src-icon"><Symbol type="lender" /></div><span className="src-number">01</span></div>
            <h3>OXYLOANS LENDERS</h3>
            <p><strong>Are you an OxyLoans lender?</strong></p>
            <p>Click here to participate in the campaign and submit your details.</p>
            <div className="src-actions"><FormLink href={forms.lender}>CLICK HERE TO FILL OUT THE OXYLOANS LENDER FORM</FormLink></div>
          </motion.article>
          <motion.article className="src-card" {...reveal(.22)} whileHover={reduced ? undefined : { y: -4, transition: { duration: 0.25, delay: 0 } }}>
            <div className="src-card-top"><div className="src-icon"><Symbol type="rice" /></div><span className="src-number">02</span></div>
            <h3>ASKOXY.AI RICE CUSTOMERS</h3>
            <p><strong>Are you an ASKOXY.AI rice customer?</strong></p>
            <p>Please select your preferred language to fill out the form.</p>
            <div className="src-actions"><FormLink href={forms.riceEnglish}>For English: Click Here to Fill Out the Form</FormLink><FormLink href={forms.riceTelugu} secondary>For Telugu: Click Here to Fill Out the Form <span lang="te">(తెలుగు)</span></FormLink></div>
          </motion.article>
        </div>
        <motion.aside className="src-reward" {...reveal(.25)} aria-labelledby="src-reward-title"><div className="src-icon"><Symbol type="gift" /></div><div><h3 id="src-reward-title">SPECIAL REWARD FOR ONE LUCKY WINNER!</h3><p>Regardless of the quantity of silver you purchase, <strong>ONE LUCKY WINNER</strong> will receive an additional <strong>5 GRAMS OF SILVER FREE</strong> as a reward!</p><p>Your participation could make you our next lucky winner!</p></div></motion.aside>
      </section>
      <footer className="src-footer"><div className="src-shell"><p>THANK YOU FOR BEING A PART OF OUR CAMPAIGN!</p><strong>GOOD LUCK!</strong></div></footer>
    </main>
  );
};

export default SilverRewardCampaign;
