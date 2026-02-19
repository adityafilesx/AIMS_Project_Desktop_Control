import React, { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { StackedCards } from './components/ui/glass-cards';
import {
    Hand, Zap, Brain, Shield, Layers, ArrowDown, ChevronRight,
    Monitor, Cpu, Wifi, Settings, Play, Star
} from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

interface LandingPageProps {
    onGetStarted: () => void;
}

export default function LandingPage({ onGetStarted }: LandingPageProps) {
    const heroRef = useRef<HTMLDivElement>(null);
    const statsRef = useRef<HTMLDivElement>(null);
    const ctaRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // Hero text entrance
        const heroElements = heroRef.current?.querySelectorAll('.hero-animate');
        if (heroElements) {
            gsap.fromTo(heroElements,
                { opacity: 0, y: 40 },
                {
                    opacity: 1, y: 0,
                    duration: 1,
                    stagger: 0.15,
                    ease: "power3.out",
                    delay: 0.3
                }
            );
        }

        // Stats counter animation
        if (statsRef.current) {
            ScrollTrigger.create({
                trigger: statsRef.current,
                start: "top 80%",
                onEnter: () => {
                    const counters = statsRef.current?.querySelectorAll('.stat-number');
                    counters?.forEach((el) => {
                        const target = parseInt(el.getAttribute('data-target') || '0');
                        gsap.fromTo(el, { innerText: 0 }, {
                            innerText: target,
                            duration: 2,
                            ease: "power2.out",
                            snap: { innerText: 1 },
                            onUpdate: function () {
                                const val = Math.round(gsap.getProperty(el, "innerText") as number);
                                el.textContent = val.toString();
                            }
                        });
                    });
                },
                once: true
            });
        }

        // CTA parallax
        if (ctaRef.current) {
            gsap.fromTo(ctaRef.current,
                { y: 60, opacity: 0 },
                {
                    y: 0, opacity: 1,
                    scrollTrigger: {
                        trigger: ctaRef.current,
                        start: "top 85%",
                        end: "top 50%",
                        scrub: 1
                    }
                }
            );
        }

        return () => {
            ScrollTrigger.getAll().forEach(t => t.kill());
        };
    }, []);

    return (
        <div className="noise-overlay" style={{ background: '#0a0a0f' }}>
            {/* ═══ Floating Nav ═══ */}
            <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 py-4"
                style={{
                    background: 'rgba(10, 10, 15, 0.6)',
                    backdropFilter: 'blur(20px) saturate(1.5)',
                    borderBottom: '1px solid rgba(255,255,255,0.04)'
                }}>
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                        style={{ background: 'linear-gradient(135deg, #00d4aa, #00b894)' }}>
                        <Hand className="w-4 h-4 text-black" />
                    </div>
                    <span className="text-white font-bold text-lg tracking-tight">GestureCtrl</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                        style={{ background: 'rgba(0,212,170,0.15)', color: '#00d4aa' }}>
                        v2.0
                    </span>
                </div>
                <div className="hidden md:flex items-center gap-8">
                    <a href="#features" className="text-sm text-white/50 hover:text-white/90 transition-colors">Features</a>
                    <a href="#how-it-works" className="text-sm text-white/50 hover:text-white/90 transition-colors">How It Works</a>
                    <a href="#stats" className="text-sm text-white/50 hover:text-white/90 transition-colors">Stats</a>
                </div>
                <button
                    onClick={onGetStarted}
                    className="text-sm font-semibold px-5 py-2 rounded-full flex items-center gap-2 cursor-pointer transition-all hover:scale-105"
                    style={{
                        background: 'linear-gradient(135deg, #00d4aa, #00b894)',
                        color: '#0a0a0f',
                        boxShadow: '0 0 20px rgba(0,212,170,0.2)'
                    }}>
                    Launch App <ChevronRight className="w-3.5 h-3.5" />
                </button>
            </nav>

            {/* ═══ Hero Section ═══ */}
            <section ref={heroRef} className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden px-6">
                {/* Grid background */}
                <div className="grid-lines absolute inset-0" />

                {/* Radial glows */}
                <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full animate-pulse-glow"
                    style={{ background: 'radial-gradient(circle, rgba(0,212,170,0.08) 0%, transparent 70%)', filter: 'blur(60px)' }} />
                <div className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full animate-pulse-glow"
                    style={{ background: 'radial-gradient(circle, rgba(79,140,255,0.06) 0%, transparent 70%)', filter: 'blur(60px)', animationDelay: '1.5s' }} />

                {/* Orbiting elements */}
                <div className="absolute" style={{ top: '30%', left: '50%', width: 0, height: 0 }}>
                    <div className="animate-orbit" style={{ animationDuration: '25s' }}>
                        <div className="w-2 h-2 rounded-full" style={{ background: 'rgba(0,212,170,0.4)' }} />
                    </div>
                </div>
                <div className="absolute" style={{ top: '40%', left: '50%', width: 0, height: 0 }}>
                    <div className="animate-orbit" style={{ animationDuration: '35s', animationDirection: 'reverse' }}>
                        <div className="w-1.5 h-1.5 rounded-full" style={{ background: 'rgba(79,140,255,0.3)' }} />
                    </div>
                </div>

                <div className="relative z-10 text-center max-w-4xl mx-auto">
                    {/* Badge */}
                    <div className="hero-animate opacity-0 inline-flex items-center gap-2 px-4 py-1.5 rounded-full mb-8 text-xs font-medium"
                        style={{
                            background: 'rgba(255,255,255,0.04)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            color: 'rgba(255,255,255,0.6)'
                        }}>
                        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                        Powered by MediaPipe + KNN
                    </div>

                    {/* Title */}
                    <h1 className="hero-animate opacity-0 text-white font-extrabold tracking-tighter leading-none mb-6"
                        style={{ fontSize: 'clamp(3rem, 8vw, 6.5rem)' }}>
                        <span>Your hands.</span>
                        <br />
                        <span className="glow-teal" style={{
                            background: 'linear-gradient(135deg, #00d4aa 0%, #4f8cff 50%, #8b5cf6 100%)',
                            WebkitBackgroundClip: 'text',
                            WebkitTextFillColor: 'transparent',
                            backgroundClip: 'text'
                        }}>
                            Your controls.
                        </span>
                    </h1>

                    {/* Subtitle */}
                    <p className="hero-animate opacity-0 text-lg md:text-xl max-w-2xl mx-auto mb-12 leading-relaxed"
                        style={{ color: 'rgba(255,255,255,0.45)' }}>
                        GestureCtrl turns your webcam into a desktop remote.
                        Define custom hand gestures, train an ML model, and fire 27+ desktop actions — all in real-time.
                    </p>

                    {/* CTA Buttons */}
                    <div className="hero-animate opacity-0 flex flex-col sm:flex-row items-center justify-center gap-4">
                        <button
                            onClick={onGetStarted}
                            className="group px-8 py-3.5 rounded-full text-base font-semibold flex items-center gap-3 cursor-pointer transition-all hover:scale-105"
                            style={{
                                background: 'linear-gradient(135deg, #00d4aa, #00b894)',
                                color: '#0a0a0f',
                                boxShadow: '0 4px 30px rgba(0,212,170,0.25)'
                            }}>
                            <Play className="w-4 h-4" />
                            Open Dashboard
                        </button>
                        <a href="#features"
                            className="px-8 py-3.5 rounded-full text-base font-medium flex items-center gap-3 transition-all hover:bg-white/5"
                            style={{
                                border: '1px solid rgba(255,255,255,0.1)',
                                color: 'rgba(255,255,255,0.7)'
                            }}>
                            See Features
                            <ArrowDown className="w-4 h-4" />
                        </a>
                    </div>
                </div>

                {/* Scroll indicator */}
                <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 opacity-40">
                    <span className="text-white text-xs tracking-widest uppercase">Scroll</span>
                    <ArrowDown className="w-4 h-4 text-white animate-bounce" />
                </div>
            </section>

            {/* ═══ How It Works — 3 Steps ═══ */}
            <section id="how-it-works" className="relative py-32 px-6">
                <div className="max-w-5xl mx-auto text-center mb-20">
                    <p className="text-xs font-semibold tracking-[0.3em] uppercase mb-4" style={{ color: '#00d4aa' }}>
                        How It Works
                    </p>
                    <h2 className="text-white text-4xl md:text-5xl font-bold tracking-tight">
                        Three simple steps
                    </h2>
                </div>

                <div className="max-w-5xl mx-auto grid md:grid-cols-3 gap-6">
                    {[
                        {
                            step: '01',
                            icon: <Hand className="w-6 h-6" />,
                            title: 'Define Gestures',
                            desc: 'Name your gesture, pick an icon, and map it to any desktop action from 27+ built-in shortcuts.',
                            color: '#00d4aa'
                        },
                        {
                            step: '02',
                            icon: <Brain className="w-6 h-6" />,
                            title: 'Train the Model',
                            desc: 'Record up to 500 sample frames via your webcam. Our KNN classifier learns your gestures in seconds.',
                            color: '#4f8cff'
                        },
                        {
                            step: '03',
                            icon: <Zap className="w-6 h-6" />,
                            title: 'Take Control',
                            desc: 'Start the camera and perform your gestures. Actions fire instantly with debounce protection.',
                            color: '#8b5cf6'
                        },
                    ].map(({ step, icon, title, desc, color }, i) => (
                        <div key={step} className="relative group rounded-2xl p-8 transition-all duration-300 hover:-translate-y-1"
                            style={{
                                background: 'rgba(255,255,255,0.02)',
                                border: '1px solid rgba(255,255,255,0.06)',
                            }}>
                            {/* Step number */}
                            <span className="text-6xl font-black absolute top-6 right-6 select-none"
                                style={{ color: 'rgba(255,255,255,0.03)' }}>
                                {step}
                            </span>

                            <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-6"
                                style={{ background: `${color}15`, color }}>
                                {icon}
                            </div>
                            <h3 className="text-white text-lg font-semibold mb-3">{title}</h3>
                            <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)' }}>
                                {desc}
                            </p>
                        </div>
                    ))}
                </div>
            </section>

            {/* ═══ Feature Showcase — Glass Cards ═══ */}
            <section id="features" className="relative">
                <div className="max-w-5xl mx-auto text-center pt-20 px-6">
                    <p className="text-xs font-semibold tracking-[0.3em] uppercase mb-4" style={{ color: '#4f8cff' }}>
                        Features
                    </p>
                    <h2 className="text-white text-4xl md:text-5xl font-bold tracking-tight mb-4">
                        Built for precision
                    </h2>
                    <p className="text-base max-w-xl mx-auto" style={{ color: 'rgba(255,255,255,0.4)' }}>
                        Scroll through the glass cards to explore every capability
                    </p>
                </div>
                <StackedCards />
            </section>

            {/* ═══ Tech Stack Bar ═══ */}
            <section className="py-20 px-6 border-t border-b" style={{ borderColor: 'rgba(255,255,255,0.04)' }}>
                <div className="max-w-5xl mx-auto">
                    <p className="text-center text-xs font-semibold tracking-[0.3em] uppercase mb-12" style={{ color: 'rgba(255,255,255,0.3)' }}>
                        Architecture
                    </p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                        {[
                            { icon: <Monitor className="w-5 h-5" />, label: 'React 18', sub: 'Dashboard UI' },
                            { icon: <Cpu className="w-5 h-5" />, label: 'MediaPipe', sub: 'Hand Detection' },
                            { icon: <Wifi className="w-5 h-5" />, label: 'WebSocket', sub: 'Real-time Bridge' },
                            { icon: <Layers className="w-5 h-5" />, label: 'scikit-learn', sub: 'KNN Classifier' },
                        ].map(({ icon, label, sub }) => (
                            <div key={label} className="flex items-center gap-4 p-4 rounded-xl"
                                style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
                                <div className="text-white/30">{icon}</div>
                                <div>
                                    <div className="text-white text-sm font-semibold">{label}</div>
                                    <div className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>{sub}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ═══ Stats Section ═══ */}
            <section id="stats" ref={statsRef} className="py-32 px-6">
                <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
                    {[
                        { value: 27, suffix: '+', label: 'Desktop Actions' },
                        { value: 21, suffix: '', label: 'Hand Landmarks' },
                        { value: 30, suffix: ' fps', label: 'Detection Speed' },
                        { value: 3, suffix: '', label: 'Microservices' },
                    ].map(({ value, suffix, label }) => (
                        <div key={label}>
                            <div className="text-4xl md:text-5xl font-bold text-white mb-2">
                                <span className="stat-number" data-target={value}>0</span>
                                <span style={{ color: '#00d4aa' }}>{suffix}</span>
                            </div>
                            <div className="text-sm" style={{ color: 'rgba(255,255,255,0.35)' }}>{label}</div>
                        </div>
                    ))}
                </div>
            </section>

            {/* ═══ Final CTA ═══ */}
            <section ref={ctaRef} className="relative py-32 px-6">
                <div className="max-w-2xl mx-auto text-center">
                    {/* Glow background */}
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-96 h-96 rounded-full"
                            style={{ background: 'radial-gradient(circle, rgba(0,212,170,0.06) 0%, transparent 70%)', filter: 'blur(80px)' }} />
                    </div>

                    <div className="relative z-10">
                        <div className="inline-flex items-center gap-1.5 mb-8">
                            {[...Array(5)].map((_, i) => (
                                <Star key={i} className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                            ))}
                        </div>
                        <h2 className="text-white text-4xl md:text-5xl font-bold tracking-tight mb-6">
                            Ready to control your desktop<br />
                            <span style={{
                                background: 'linear-gradient(135deg, #00d4aa, #4f8cff)',
                                WebkitBackgroundClip: 'text',
                                WebkitTextFillColor: 'transparent',
                                backgroundClip: 'text'
                            }}>
                                with your hands?
                            </span>
                        </h2>
                        <p className="text-base mb-10 max-w-lg mx-auto" style={{ color: 'rgba(255,255,255,0.4)' }}>
                            No downloads, no installs. Just your webcam and a browser.
                            Start defining gestures in under a minute.
                        </p>
                        <button
                            onClick={onGetStarted}
                            className="px-10 py-4 rounded-full text-lg font-bold flex items-center gap-3 mx-auto cursor-pointer transition-all hover:scale-105"
                            style={{
                                background: 'linear-gradient(135deg, #00d4aa, #00b894)',
                                color: '#0a0a0f',
                                boxShadow: '0 4px 40px rgba(0,212,170,0.3)'
                            }}>
                            <Play className="w-5 h-5" />
                            Launch GestureCtrl
                        </button>
                    </div>
                </div>
            </section>

            {/* ═══ Footer ═══ */}
            <footer className="py-8 px-6 text-center" style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                <p className="text-xs" style={{ color: 'rgba(255,255,255,0.2)' }}>
                    GestureCtrl v2.0 · Built with MediaPipe, React, and Node.js · MIT License
                </p>
            </footer>
        </div>
    );
}
