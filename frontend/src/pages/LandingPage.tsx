import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Link2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';

export const LandingPage: React.FC = () => {
  const { user } = useAuth();

  const features = [
    {
      icon: Lock,
      title: 'AES-256-GCM Envelope Encryption',
      desc: 'Every file is encrypted with a unique random Data Encryption Key before touching disk, wrapped with a 256-bit Master KEK.',
    },
    {
      icon: Link2,
      title: 'Zero-Leak Share Links',
      desc: 'Cryptographically random tokens stored only as SHA-256 hashes. Enforce passwords, expirations, email allowlists, and download limits.',
    },
    {
      icon: ShieldCheck,
      title: 'SHA-256 Integrity Verification',
      desc: 'Every download verifies both GCM authentication tags and SHA-256 content hashes to detect tampering immediately.',
    },
    {
      icon: Activity,
      title: 'Real-Time Security Audit Log',
      desc: 'Monitor logins, downloads, permission changes, link revocations, and failed access attempts in your Security Center.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#050814] text-slate-100 flex flex-col">
      <header className="border-b border-slate-800/80 bg-[#050814]/80 backdrop-blur-xl sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Logo size="md" />
          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-sm font-medium text-white flex items-center gap-1.5"
              >
                Open Vault
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-sm font-medium text-white shadow-lg shadow-blue-500/20"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden py-20 sm:py-28 px-4 sm:px-6">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-600/15 via-violet-600/5 to-transparent pointer-events-none" />
          <div className="max-w-4xl mx-auto text-center relative z-10">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium mb-6"
            >
              <KeyRound className="w-3.5 h-3.5" />
              AES-256-GCM • Envelope Key Wrapping • SHA-256 Verified
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.05 }}
              className="text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.1]"
            >
              Encrypted File Sharing{' '}
              <span className="bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent">
                Built for Security Teams
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
              className="mt-6 text-base sm:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed"
            >
              Store, manage, and share sensitive documents with per-file encryption keys,
              password-protected expiring links, instant revocation, and full audit telemetry.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.15 }}
              className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4"
            >
              <Link
                to={user ? '/dashboard' : '/register'}
                className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-medium text-sm flex items-center justify-center gap-2 shadow-xl shadow-blue-500/20 transition-all"
              >
                {user ? 'Go to Dashboard' : 'Create Free Vault'}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="w-full sm:w-auto px-7 py-3.5 rounded-xl border border-slate-700 hover:border-slate-600 bg-slate-900/60 text-slate-200 font-medium text-sm transition-colors"
              >
                Sign In to Existing Account
              </Link>
            </motion.div>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> No plaintext on disk
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Magic-byte file validation
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Instant link revocation
              </span>
            </div>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-24">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="p-6 rounded-2xl bg-[#0b1124]/80 border border-slate-800/80 hover:border-blue-500/30 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-semibold text-white">{f.title}</h3>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        SecureVault – Encrypted File Sharing Platform • AES-256-GCM Protected
      </footer>
    </div>
  );
};
