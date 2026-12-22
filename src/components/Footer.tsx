import { PhoneCall, ArrowUp } from 'lucide-react';
import '../styles/Footer.css';

const Footer = () => {
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  return (
    <footer className="app-footer">
      {/* <div className="footer-content">
        <div className="footer-grid"> */}
      {/* Brand Section */}
      {/* <div className="footer-section brand-section">
            <img 
              src="https://www.askoxy.ai/static/media/askoxylogoblack.56dbb158b7a0beaf4fbe.png" 
              alt="ASKOXY.AI" 
              className="footer-logo-img"
            />
            <p className="footer-description">
              ASKOXY.AI offers unlimited ChatGPT prompts, empowering innovation without cost barriers.
            </p>
          </div> */}

      {/* Services Section */}
      {/* <div className="footer-section">
            <h4 className="footer-heading">Services</h4>
            <ul className="footer-links">
              <li><a href="#ai-training">AI & GEN AI Training</a></li>
              <li><a href="#legal">Legal Knowledge</a></li>
              <li><a href="#study-abroad">Study Abroad</a></li>
              <li><a href="#rotary">My Rotary</a></li>
              <li><a href="#careers">We Are Hiring</a></li>
              <li><a href="#contact">Contact Us</a></li>
            </ul>
          </div> */}

      {/* Company & Contact Section */}
      {/* <div className="footer-section">
            <h4 className="footer-heading">Company</h4>
            <div className="footer-contact">
              <p className="company-name">OXYIDEAS PARTNERS LLP</p>
              <p className="company-address">
                Miyapur Metro, ASKOXY.AI<br />
                Hyderabad, Telangana - 500049
              </p>
              <p className="contact-item">
                <strong>Email:</strong><br />
                <a href="mailto:support@oxygold.ai">support@oxygold.ai</a>
              </p>
              <p className="contact-item">
                <strong>Phone:</strong><br />
                <a href="tel:+918143271103">+91 81432 71103</a><br />
                <a href="tel:+919110564106">+91 91105 64106</a>
              </p>
            </div>
          </div> */}

      {/* App Download Section */}
      {/* <div className="footer-section app-section">
            <h4 className="footer-heading">Get Our App</h4>
            <p className="app-description">
              Download ASKOXY.AI for a seamless experience.
            </p>
            <div className="app-buttons">
              <a href="#app-store" className="app-button">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.71 19.5C17.88 20.74 17 21.95 15.66 21.97C14.32 22 13.89 21.18 12.37 21.18C10.84 21.18 10.37 21.95 9.09997 22C7.78997 22.05 6.79997 20.68 5.95997 19.47C4.24997 17 2.93997 12.45 4.69997 9.39C5.56997 7.87 7.12997 6.91 8.81997 6.88C10.1 6.86 11.32 7.75 12.11 7.75C12.89 7.75 14.37 6.68 15.92 6.84C16.57 6.87 18.39 7.1 19.56 8.82C19.47 8.88 17.39 10.1 17.41 12.63C17.44 15.65 20.06 16.66 20.09 16.67C20.06 16.74 19.67 18.11 18.71 19.5ZM13 3.5C13.73 2.67 14.94 2.04 15.94 2C16.07 3.17 15.6 4.35 14.9 5.19C14.21 6.04 13.07 6.7 11.95 6.61C11.8 5.46 12.36 4.26 13 3.5Z"/>
                </svg>
                <div className="app-text">
                  <span className="app-label">Download on the</span>
                  <span className="app-name">App Store</span>
                </div>
              </a>
              <a href="#play-store" className="app-button">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3,20.5V3.5C3,2.91 3.34,2.39 3.84,2.15L13.69,12L3.84,21.85C3.34,21.6 3,21.09 3,20.5M16.81,15.12L6.05,21.34L14.54,12.85L16.81,15.12M20.16,10.81C20.5,11.08 20.75,11.5 20.75,12C20.75,12.5 20.53,12.9 20.18,13.18L17.89,14.5L15.39,12L17.89,9.5L20.16,10.81M6.05,2.66L16.81,8.88L14.54,11.15L6.05,2.66Z"/>
                </svg>
                <div className="app-text">
                  <span className="app-label">GET IT ON</span>
                  <span className="app-name">Google Play</span>
                </div>
              </a>
            </div>
          </div> */}
      {/* </div>
      </div> */}

      {/* Google Play Store */}
      <div style={{ display: "flex", justifyContent: "center", padding: "16px 0 8px" }}>
        <a
          href="https://play.google.com/store/apps/details?id=com.oxygold.ai&hl=en_IN"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block transition-transform duration-200 hover:scale-105"
        >
          <img
            src="https://s2.rdbuz.com/web/images/homeV2/appinstall/playStore.svg"
            alt="Get it on Google Play"
            className="w-28 sm:w-32 h-auto"
          />
        </a>
      </div>

      {/* Company Information Bar */}
      <div
        style={{
          maxWidth: 1200,
          margin: '0 auto',
          padding: '12px 16px',
          textAlign: 'center',
          fontSize: 13,
          lineHeight: 1.6,
          color: 'rgba(255,255,255,0.85)',
        }}
      >
        <div>
          <strong>Legal Business Name:</strong> OXYIDEAS PARTNERS LLP &nbsp;|&nbsp;{' '}
          <strong>Brand Name:</strong> OXYGOLD.AI
        </div>
        <div>
          <strong>Registered Office Address:</strong> CC-02, Indu Fortune Fields, KPHB, Hyderabad, Telangana – 500085, India.
        </div>
        <div>
          <strong>Customer Support:</strong>{' '}
          <a href="tel:+918143271103" style={{ color: '#f5d36c' }}>+91 81432 71103</a> &nbsp;|&nbsp;{' '}
          <strong>Toll-Free:</strong>{' '}
          <a href="tel:04041897778" style={{ color: '#f5d36c' }}>040 4189 7778</a> &nbsp;|&nbsp;{' '}
          <strong>Email:</strong>{' '}
          <a href="mailto:support@oxygold.ai" style={{ color: '#f5d36c' }}>support@oxygold.ai</a>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="footer-bottom">
        <div className="footer-bottom-content">
          {/* Toll Free Helpline Badge (Left side bottom) */}
          <a href="tel:04041897778" className="footer-toll-free-pill" title="Click to call Toll Free Helpline">
            <div className="toll-free-icon-circle">
              <PhoneCall size={18} />
            </div>
            <div className="toll-free-info">
              <span className="toll-free-label">
                TOLL FREE HELPLINE • 24/7
              </span>
              <span className="toll-free-number">040 4189 7778</span>
            </div>
          </a>

          <p className="copyright">
            © 2026 OXYGOLD.AI (OXYIDEAS PARTNERS LLP). All rights reserved.
          </p>
          <div className="footer-bottom-links">
            <button
              type="button"
              onClick={scrollToTop}
              className="footer-back-to-top"
              aria-label="Back to Top"
              title="Back to Top"
            >
              <span>Back to Top</span>
              <ArrowUp size={13} className="back-to-top-icon" />
            </button>
            <span className="separator">|</span>
            <a href="/about">About Us</a>
            <span className="separator">|</span>
            <a href="/contact">Contact Us</a>
            <span className="separator">|</span>
            <a href="/terms">Terms & Conditions</a>
            <span className="separator">|</span>
            <a href="/privacy">Privacy Policy</a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
