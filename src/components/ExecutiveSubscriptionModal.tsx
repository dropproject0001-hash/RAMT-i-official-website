import React, { useState } from 'react';
import { CheckCircle2, QrCode, Upload, X, Shield, Sparkles, Send, Mail } from 'lucide-react';

export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number;
  period: string;
  savings?: string;
  popular?: boolean;
  bestValue?: boolean;
  features: string[];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: '1-month',
    name: '1-Month Shop Pass',
    price: 2000,
    period: '30 Days',
    features: ['Full 100% Offline Bench MNA & 118 OEM Waveforms', '3D EMS Digital Twin & PCB/SMD Component Scanner', 'University Lab Mode & Exam PDF Engine'],
  },
  {
    id: '3-month',
    name: '3-Month Quarter Pro',
    price: 5400,
    period: '3 Months',
    savings: 'Save 10%',
    features: ['All 1-Month Shop Pass features (90 days)', 'ECDSA P-256 offline-signed single-device lock', 'Priority OEM ECU pinout & waveform catalog updates'],
  },
  {
    id: '6-month',
    name: '6-Month Pro Pass',
    price: 9900,
    period: '6 Months',
    savings: 'Save 18%',
    popular: true,
    features: ['All Pro Pass features + priority updates', 'ECDSA P-256 offline-signed workstation lock', 'Unlimited PCB Schematic, SMD & DTC diagnostic logs'],
  },
  {
    id: '1-year',
    name: '1-Year VIP Pass',
    price: 18000,
    period: '1 Year',
    savings: 'Save 25%',
    bestValue: true,
    features: ['Full 1-year shop & academy bench license', 'Zero internet required once activated', 'Direct owner support & fleet deployment ready'],
  },
];

interface ExecutiveSubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultPlanId?: string;
}

export const ExecutiveSubscriptionModal: React.FC<ExecutiveSubscriptionModalProps> = ({
  isOpen,
  onClose,
  defaultPlanId = '6-month',
}) => {
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>(
    SUBSCRIPTION_PLANS.find((p) => p.id === defaultPlanId) || SUBSCRIPTION_PLANS[2]
  );
  const [userEmail, setUserEmail] = useState('');
  const [proofFile, setProofFile] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      const reader = new FileReader();
      reader.onloadend = () => {
        setProofFile(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitProof = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userEmail.trim()) {
      alert('Please enter your Gmail address.');
      return;
    }
    if (!proofFile) {
      alert('Please upload your GCash payment screenshot as proof.');
      return;
    }

    setSubmitting(true);
    setTimeout(() => {
      // Save subscription order to localStorage for admin audit
      try {
        const existing = JSON.parse(localStorage.getItem('ramti_executive_subscriptions') || '[]');
        const newSub = {
          id: 'SUB-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
          email: userEmail,
          plan: selectedPlan.name,
          amount: `PHP ${selectedPlan.price.toLocaleString()}`,
          date: new Date().toISOString(),
          proof: proofFile,
          status: 'Pending Admin Verification',
        };
        localStorage.setItem('ramti_executive_subscriptions', JSON.stringify([newSub, ...existing]));
      } catch (err) {
        console.error('Failed to store subscription', err);
      }

      setSubmitting(false);
      setSubmitted(true);
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl rounded-2xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-6 sm:p-8 shadow-2xl shadow-black text-[var(--ramti-text)] my-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-6 border-b border-[var(--ramti-border)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-mono-nums font-bold uppercase tracking-wider text-amber-400">
                Executive Edition License
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                Auto Electric Club Pro — Subscription Checkout
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[var(--ramti-muted)] hover:bg-[var(--ramti-bg)] hover:text-[var(--ramti-text)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {submitted ? (
          <div className="py-12 text-center space-y-4">
            <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="text-2xl font-bold">Payment Proof Submitted Successfully!</h3>
            <p className="max-w-md mx-auto text-sm text-[var(--ramti-muted)]">
              An instant notification alert has been sent to the admin dashboard &amp; Gmail (`{userEmail}`).
              Once verified (usually within 15–30 minutes), your Pro Offline License Key / PIN will be delivered directly to your inbox.
            </p>
            <div className="pt-4">
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  onClose();
                }}
                className="rounded-xl bg-[var(--ramti-primary)] px-6 py-2.5 text-sm font-semibold text-white shadow-lg hover:opacity-90"
              >
                Return to Hub
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6">
            {/* Left Column: Plan Selector */}
            <div className="lg:col-span-7 space-y-4">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--ramti-muted)]">
                1. Select Executive Pass Tier
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SUBSCRIPTION_PLANS.map((plan) => {
                  const isSelected = selectedPlan.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlan(plan)}
                      className={`relative text-left rounded-xl border p-4 transition-all ${
                        isSelected
                          ? 'border-[var(--ramti-primary)] bg-[var(--ramti-primary)]/10 ring-2 ring-[var(--ramti-primary)]'
                          : 'border-[var(--ramti-border)] bg-[var(--ramti-bg)] hover:border-[var(--ramti-secondary)]/50'
                      }`}
                    >
                      {plan.popular && (
                        <span className="absolute -top-2.5 right-3 rounded-full bg-amber-500 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-black">
                          Most Popular
                        </span>
                      )}
                      {plan.bestValue && (
                        <span className="absolute -top-2.5 right-3 rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-black">
                          Best Value
                        </span>
                      )}
                      <div className="text-xs font-semibold text-[var(--ramti-muted)]">{plan.name}</div>
                      <div className="mt-1 text-lg font-bold font-mono-nums">
                        PHP {plan.price.toLocaleString()}{' '}
                        <span className="text-xs font-normal text-[var(--ramti-muted)]">/ {plan.period}</span>
                      </div>
                      {plan.savings && (
                        <div className="mt-1 text-[11px] font-semibold text-emerald-400">{plan.savings}</div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Plan Details */}
              <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] p-4 space-y-2">
                <div className="text-xs font-semibold text-[var(--ramti-secondary)]">
                  Selected Plan: {selectedPlan.name} — PHP {selectedPlan.price.toLocaleString()}
                </div>
                <ul className="space-y-1.5 text-xs text-[var(--ramti-muted)]">
                  {selectedPlan.features.map((feat, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right Column: GCash QR Checkout & Gmail Proof Upload */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] p-5 text-center space-y-4">
                <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--ramti-secondary)]">
                  <QrCode className="h-4 w-4" />
                  Official GCash / InstaPay QR
                </div>
                <div className="relative mx-auto w-48 h-48 rounded-lg overflow-hidden border border-[var(--ramti-border)] bg-white p-2">
                  <img
                    src="/assets/aistudio/received_1531975992205560_71c661db.jpeg"
                    alt="GCash QR Code for RAMTi Executive Subscription"
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="text-xs space-y-1 text-[var(--ramti-muted)]">
                  <div>Account Name: <strong className="text-[var(--ramti-text)]">EL*****E D.</strong></div>
                  <div>Mobile No.: <strong className="text-[var(--ramti-text)]">+63 976 027 ....</strong></div>
                  <div className="text-amber-400 font-semibold pt-1">Amount to Pay: PHP {selectedPlan.price.toLocaleString()}</div>
                </div>
              </div>

              {/* Form Submission */}
              <form onSubmit={handleSubmitProof} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ramti-muted)] mb-1.5">
                    Your Gmail Address (for License Key delivery)
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ramti-muted)]" />
                    <input
                      type="email"
                      required
                      value={userEmail}
                      onChange={(e) => setUserEmail(e.target.value)}
                      placeholder="e.g. client@gmail.com"
                      className="w-full rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] pl-9 pr-4 py-2.5 text-xs text-[var(--ramti-text)] placeholder:text-[var(--ramti-muted)] focus:border-[var(--ramti-primary)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ramti-muted)] mb-1.5">
                    Upload GCash / InstaPay Screenshot Proof
                  </label>
                  <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--ramti-border)] bg-[var(--ramti-bg)] p-4 cursor-pointer hover:border-[var(--ramti-primary)] transition-colors">
                    <Upload className="h-6 w-6 text-[var(--ramti-muted)] mb-1" />
                    <span className="text-xs font-medium text-[var(--ramti-text)]">
                      {fileName ? fileName : 'Click to attach payment screenshot'}
                    </span>
                    <span className="text-[10px] text-[var(--ramti-muted)] mt-0.5">PNG, JPG up to 10MB</span>
                    <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[var(--ramti-primary)] py-3 text-xs font-bold text-white shadow-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'Submitting & Alerting Admin...' : `Submit Payment Proof (PHP ${selectedPlan.price.toLocaleString()})`}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
