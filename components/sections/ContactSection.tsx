'use client';

import { useEffect, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { ArrowUpRight, Check, Copy, Github, Linkedin, LoaderCircle, Mail, Send, Twitter } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  chapterRefreshPriority,
  chapterScrollState,
  chapters,
  registerChapterLifecycle,
  resetContactVisit,
  setChapterScroll,
} from '@/lib/chapters';
import { scrollToSection } from '@/lib/navigation';
import { SectionHeading } from './SectionHeading';

gsap.registerPlugin(ScrollTrigger);

const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
const contactChapterIndex = chapters.findIndex(({ id }) => id === 'contact');
if (contactChapterIndex < 0) throw new Error('The Contact chapter is missing from the chapter registry.');

const PANEL_BORDER_DIM = 'rgba(168, 180, 218, 0.08)';
const PANEL_BORDER_ACCENT = 'rgba(124, 92, 255, 0.5)';
const REVEAL_START = 'top 85%';
const SCROLL_JUMP_RATIO = 0.8;
const PAGE_END_TOLERANCE = 4;
const MAGNETIC_RADIUS = 60;
const MAGNETIC_MAX_OFFSET = 10;
const FORM_FOCUS_FALLBACK_MS = 2000;

const socialLinks = [
  { label: 'GitHub', href: 'https://github.com/Aarnavanand', icon: Github },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/aarnav-anand-aa163728a/', icon: Linkedin },
  { label: 'X', href: 'https://x.com/_aarnavthakur_', icon: Twitter },
];

function queryAll<T extends Element>(root: ParentNode, selector: string) {
  return Array.from(root.querySelectorAll<T>(selector));
}

function focusWhenScrollSettles(field: HTMLElement) {
  const isInView = () => {
    const { top, bottom } = field.getBoundingClientRect();
    return top >= 0 && bottom <= window.innerHeight;
  };
  if (isInView()) {
    field.focus({ preventScroll: true });
    return;
  }

  const focusField = () => {
    window.removeEventListener('scrollend', focusField);
    window.clearTimeout(fallbackTimer);
    field.focus({ preventScroll: true });
  };
  const fallbackTimer = window.setTimeout(focusField, FORM_FOCUS_FALLBACK_MS);
  window.addEventListener('scrollend', focusField);
}

export function ContactSection({ quickView }: { quickView: boolean }) {
  const sectionRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const layout = section.querySelector<HTMLElement>('.contact-layout');
    const glow = section.querySelector<HTMLElement>('.contact-glow');
    const heading = section.querySelector<HTMLElement>('.contact-heading');
    if (!layout || !glow || !heading) return;

    const headlineWords = queryAll<HTMLElement>(heading, '.contact-word');
    const introItems = [
      ...queryAll<HTMLElement>(heading, '.section-description'),
      ...queryAll<HTMLElement>(section, '.contact-talk-button'),
      ...queryAll<HTMLElement>(section, '.contact-email-row'),
      ...queryAll<HTMLElement>(section, '.contact-social-links'),
      ...queryAll<HTMLElement>(section, '.resume-link'),
    ];
    const formLabels = queryAll<HTMLElement>(section, '.contact-form > label:not(.honeypot)');
    const sendButtons = queryAll<HTMLElement>(section, '.contact-send-button');
    const footerLines = queryAll<HTMLElement>(document, '.site-footer .footer-closing-line');
    const revealTargets = [layout, glow, ...headlineWords, ...introItems, ...formLabels, ...sendButtons, ...footerLines];

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canAnimate = !reducedMotion && !quickView;
    const debugScroll = new URLSearchParams(window.location.search).get('debug') === 'scroll';
    const isAtPageEnd = () => window.scrollY >= ScrollTrigger.maxScroll(window) - PAGE_END_TOLERANCE;

    let revealTimeline: gsap.core.Timeline | null = null;
    let revealed = false;
    let jumpedSinceEnter = false;
    let previousScrollY = window.scrollY;

    const clearRevealProps = () => gsap.set(revealTargets, { clearProps: 'opacity,transform,borderColor' });

    const finishReveal = () => {
      revealTimeline?.kill();
      revealTimeline = null;
      revealed = true;
      chapterScrollState.contact.revealed = true;
      clearRevealProps();
    };

    const buildReveal = () => {
      revealTimeline?.kill();
      revealed = false;
      chapterScrollState.contact.revealed = false;
      revealTimeline = gsap.timeline({
        paused: true,
        defaults: { duration: 0.6, ease: 'expo.out' },
        onComplete: finishReveal,
      })
        .fromTo(layout, { opacity: 0, y: 24, borderColor: PANEL_BORDER_DIM }, { opacity: 1, y: 0, borderColor: PANEL_BORDER_ACCENT, duration: 0.8 }, 0)
        .fromTo(glow, { opacity: 0, scale: 0.96 }, { opacity: 0.55, scale: 1 }, 0.1)
        .fromTo(headlineWords, { opacity: 0, y: 16 }, { opacity: 1, y: 0, stagger: 0.06 }, 0.2)
        .fromTo(introItems, { opacity: 0, y: 12 }, { opacity: 1, y: 0, stagger: 0.06 }, '>-0.2')
        .fromTo(formLabels, { opacity: 0, y: 12 }, { opacity: 1, y: 0, stagger: 0.05 }, '>-0.1')
        .fromTo(sendButtons, { opacity: 0, y: 12 }, { opacity: 1, y: 0 }, '>-0.1')
        .fromTo(footerLines, { opacity: 0, y: 12 }, { opacity: 1, y: 0 }, '>-0.1');
    };

    const playReveal = () => {
      if (!canAnimate || revealed || !revealTimeline) return;
      revealTimeline.play(0);
    };

    const resetVisit = () => {
      if (!canAnimate) return;
      if (!revealed && !chapterScrollState.contact.waved && !chapterScrollState.contact.warped) return;
      resetContactVisit();
      buildReveal();
    };

    const onScroll = () => {
      const currentY = window.scrollY;
      if (Math.abs(currentY - previousScrollY) > window.innerHeight * SCROLL_JUMP_RATIO) jumpedSinceEnter = true;
      previousScrollY = currentY;
      if (currentY <= PAGE_END_TOLERANCE) {
        resetVisit();
        return;
      }
      if (!revealed && isAtPageEnd()) finishReveal();
    };
    const onRefresh = () => {
      if (!revealed && isAtPageEnd()) finishReveal();
    };

    const triggerHasPassed = section.getBoundingClientRect().top <= window.innerHeight * 0.85;
    if (canAnimate && !triggerHasPassed && !isAtPageEnd()) buildReveal();
    else finishReveal();

    const revealTrigger = ScrollTrigger.create({
      trigger: section,
      start: REVEAL_START,
      onEnter: () => {
        if (jumpedSinceEnter) finishReveal();
        else playReveal();
        jumpedSinceEnter = false;
      },
    });

    const writeChapterState = (active: boolean, progress: number) => {
      const contactState = chapterScrollState.contact;
      contactState.active = active;
      contactState.progress = isAtPageEnd() ? 1 : progress;
      if (active) setChapterScroll(contactChapterIndex, contactState.progress);
      if (active) section.dataset.chapterActive = 'true';
      else delete section.dataset.chapterActive;
      if (debugScroll) {
        console.info('[contact-debug]', {
          progress: contactState.progress,
          waved: contactState.waved,
          warped: contactState.warped,
          revealed: contactState.revealed,
        });
      }
    };

    const unregisterLifecycle = registerChapterLifecycle('contact', {
      enter: () => { section.dataset.chapterActive = 'true'; },
      exit: () => { delete section.dataset.chapterActive; },
    });

    const progressTween = gsap.to({ value: 0 }, {
      value: 1,
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top bottom',
        end: 'bottom bottom',
        scrub: true,
        refreshPriority: chapterRefreshPriority('contact'),
        onToggle: (self) => writeChapterState(self.isActive, self.progress),
        onUpdate: (self) => writeChapterState(self.isActive, self.progress),
        onLeave: () => setChapterScroll(contactChapterIndex, 1),
        onLeaveBack: () => setChapterScroll(contactChapterIndex - 1, 1),
      },
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    ScrollTrigger.addEventListener('refresh', onRefresh);

    return () => {
      window.removeEventListener('scroll', onScroll);
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      revealTrigger.kill();
      revealTimeline?.kill();
      progressTween.kill();
      unregisterLifecycle();
      clearRevealProps();
      chapterScrollState.contact.active = false;
      chapterScrollState.contact.progress = 0;
      delete section.dataset.chapterActive;
    };
  }, [quickView]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || quickView) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (reducedMotion || !finePointer) return;

    const cleanups = queryAll<HTMLElement>(section, '.contact-magnetic').map((element) => {
      const label = element.querySelector<HTMLElement>('.magnetic-label');
      const targets = label ? [element, label] : [element];
      const spring = { duration: 0.4, ease: 'power3.out' };
      const moveX = gsap.quickTo(element, 'x', spring);
      const moveY = gsap.quickTo(element, 'y', spring);
      const moveLabelX = label ? gsap.quickTo(label, 'x', spring) : null;
      const moveLabelY = label ? gsap.quickTo(label, 'y', spring) : null;
      let engaged = false;

      const release = () => {
        if (!engaged) return;
        engaged = false;
        gsap.to(targets, { x: 0, y: 0, duration: 0.6, ease: 'expo.out', overwrite: 'auto' });
      };
      const onPointerMove = (event: PointerEvent) => {
        const bounds = element.getBoundingClientRect();
        const nearestX = Math.min(Math.max(event.clientX, bounds.left), bounds.right);
        const nearestY = Math.min(Math.max(event.clientY, bounds.top), bounds.bottom);
        if (Math.hypot(event.clientX - nearestX, event.clientY - nearestY) > MAGNETIC_RADIUS) {
          release();
          return;
        }
        engaged = true;
        const offsetX = Math.max(-MAGNETIC_MAX_OFFSET, Math.min(MAGNETIC_MAX_OFFSET, (event.clientX - (bounds.left + bounds.width / 2)) * 0.25));
        const offsetY = Math.max(-MAGNETIC_MAX_OFFSET, Math.min(MAGNETIC_MAX_OFFSET, (event.clientY - (bounds.top + bounds.height / 2)) * 0.25));
        moveX(offsetX);
        moveY(offsetY);
        moveLabelX?.(offsetX * 1.4);
        moveLabelY?.(offsetY * 1.4);
      };
      const press = () => gsap.to(element, { scale: 0.98, duration: 0.1, ease: 'power1.out' });
      const unpress = () => gsap.to(element, { scale: 1, duration: 0.2, ease: 'power2.out' });

      window.addEventListener('pointermove', onPointerMove, { passive: true });
      element.addEventListener('pointerdown', press);
      element.addEventListener('pointerup', unpress);
      element.addEventListener('pointerleave', unpress);

      return () => {
        window.removeEventListener('pointermove', onPointerMove);
        element.removeEventListener('pointerdown', press);
        element.removeEventListener('pointerup', unpress);
        element.removeEventListener('pointerleave', unpress);
        gsap.killTweensOf(targets);
        gsap.set(targets, { clearProps: 'transform' });
      };
    });

    return () => cleanups.forEach((cleanup) => cleanup());
  }, [quickView]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setMessage('');

    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok) throw new Error(result.error ?? 'Unable to send your message.');
      form.reset();
      setStatus('sent');
      setMessage("Message sent. I'll reply soon.");
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    }
  }

  async function copyEmail() {
    if (!contactEmail) return;

    try {
      await navigator.clipboard.writeText(contactEmail);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  }

  function focusContactForm(event: ReactMouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    const nameField = formRef.current?.querySelector<HTMLElement>('input[name="name"]');
    scrollToSection('contact-form');
    if (nameField) focusWhenScrollSettles(nameField);
  }

  return (
    <section id="contact" ref={sectionRef} className="content-section contact-section scroll-mt-24">
      <SectionHeading
        chapterId="contact"
        className="contact-heading"
        eyebrow="EXPANSION"
        title={(
          <>
            <span className="contact-word">What&apos;s</span>{' '}
            <span className="contact-word contact-accent">next?</span>
          </>
        )}
        description="Open to SDE-1 roles in Delhi NCR (Noida, Gurgaon) or remote."
      />
      <div className="contact-layout">
        <span className="contact-glow" aria-hidden="true" />
        <div className="contact-direct">
          <span className="contact-icon"><Mail size={21} aria-hidden="true" /></span>
          <h3>Let's make what's next.</h3>
          <p>For an opportunity, a collaboration, or a thoughtful hello.</p>
          <a className="button button-primary contact-talk-button contact-magnetic" href="#contact-form" onClick={focusContactForm}>
            <span className="magnetic-label">Let&apos;s talk</span> <ArrowUpRight size={16} aria-hidden="true" />
          </a>
          {contactEmail ? (
            <div className="contact-email-row">
              <a className="text-link contact-email" href={`mailto:${contactEmail}`}>{contactEmail}</a>
              <button className="contact-copy-button" type="button" onClick={copyEmail}>
                {copyStatus === 'copied' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copyStatus === 'copied' ? 'Copied' : 'Copy email'}
              </button>
              <span className="contact-copy-status" role="status" aria-live="polite">
                {copyStatus === 'error' ? 'Unable to copy email. Please copy it manually.' : ''}
              </span>
            </div>
          ) : process.env.NODE_ENV === 'development' ? (
            <p className="muted-copy">Set <code>NEXT_PUBLIC_CONTACT_EMAIL</code> to show a direct email.</p>
          ) : null}
          <div className="social-links contact-social-links" role="group" aria-label="Social profiles">
            {socialLinks.map(({ label, href, icon: Icon }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label}>
                <Icon size={18} aria-hidden="true" />
              </a>
            ))}
          </div>
          <a className="resume-link" href="/resume.pdf" download>
            Download resume <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
        <form id="contact-form" ref={formRef} className="contact-form" onSubmit={handleSubmit}>
          <label>
            <span>Your name</span>
            <input name="name" autoComplete="name" required maxLength={100} />
          </label>
          <label>
            <span>Email address</span>
            <input name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
          <label>
            <span>Subject</span>
            <input name="subject" required maxLength={160} />
          </label>
          <label className="contact-message-field">
            <span>Message</span>
            <textarea name="message" rows={5} required maxLength={4000} />
          </label>
          <label className="honeypot" aria-hidden="true">
            <span>Leave this field empty</span><input name="company" tabIndex={-1} autoComplete="off" />
          </label>
          <button className="button button-primary contact-send-button contact-magnetic" type="submit" disabled={status === 'sending'}>
            {status === 'sending' ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}
            <span className="magnetic-label">{status === 'sending' ? 'Sending…' : 'Send message'}</span>
          </button>
          <p className={`form-message form-message-${status}`} role={status === 'error' ? 'alert' : 'status'} aria-live="polite">
            {message}
          </p>
        </form>
      </div>
    </section>
  );
}
